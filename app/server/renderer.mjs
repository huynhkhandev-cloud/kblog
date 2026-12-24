// Public renderer: serves the built site, sets real 404s, puts article metadata and escaped text in the
// first response for crawlers, and owns /rss.xml, /sitemap.xml and its shards.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { pathToFileURL } from 'node:url'

const PORT = Number(process.env.RENDERER_PORT ?? 4173)
const API = process.env.API_INTERNAL_URL ?? 'http://localhost:3000/api/v1'
const ORIGIN = (process.env.PUBLIC_ORIGIN ?? `http://localhost:${PORT}`).replace(/\/$/, '')
const DIST = join(import.meta.dirname, '..', 'dist')
const SERVER_BUNDLE = join(import.meta.dirname, '..', 'dist-server', 'entry-server.js')
const BASE = '/api/v1'
const SHARD_SIZE = 5000
const MAX_CONCURRENT = 2
const DEADLINE_MS = 90_000
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  ...(process.env.NODE_ENV === 'production' && { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload' }),
}
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' }

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

async function api(path, signal) {
  const response = await fetch(`${API}${path}`, { signal, headers: { accept: 'application/json' } })
  if (!response.ok) throw Object.assign(new Error(`API ${response.status}`), { status: response.status })
  return response.json()
}

let active = 0
/** At most two generators at once and 90 seconds per traversal. */
async function traverse(handler) {
  if (active >= MAX_CONCURRENT) throw Object.assign(new Error('busy'), { status: 503 })
  active += 1
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), DEADLINE_MS)
  try {
    let cursor
    do {
      const page = await api(`/public/posts?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, controller.signal)
      await handler(page.items)
      cursor = page.next_cursor
    } while (cursor)
  } finally {
    clearTimeout(timer)
    active -= 1
  }
}

const MAX_SHARD_URLS = 45_000

/** One cursor chain; posts, plus the authors and terms those posts use, deduplicated. */
async function sitemap_groups() {
  const posts = new Map()
  const authors = new Map()
  const terms = new Map()
  await traverse(async (items) => {
    for (const post of items) {
      posts.set(post.slug, { loc: `${ORIGIN}/posts/${encodeURIComponent(post.slug)}`, lastmod: post.live_updated_at ?? post.published_at })
      if (post.author?.handle) authors.set(post.author.handle, { loc: `${ORIGIN}/authors/${encodeURIComponent(post.author.handle)}` })
      if (post.category?.slug) terms.set(`categories/${post.category.slug}`, { loc: `${ORIGIN}/categories/${encodeURIComponent(post.category.slug)}` })
      for (const tag of post.tags ?? []) terms.set(`tags/${tag.slug}`, { loc: `${ORIGIN}/tags/${encodeURIComponent(tag.slug)}` })
    }
  })
  return { posts: [...posts.values()], pages: [{ loc: `${ORIGIN}/` }, ...authors.values(), ...terms.values()] }
}

/** Shard 1 holds home, authors and terms. The rest hold articles, split at the URL bound. */
const to_shards = ({ posts, pages }) => {
  const shards = [pages.slice(0, MAX_SHARD_URLS)]
  for (let i = 0; i < posts.length; i += SHARD_SIZE) shards.push(posts.slice(i, i + SHARD_SIZE))
  return shards
}

const xml = (body, type = 'application/xml') => ({ status: 200, type: `${type}; charset=utf-8`, body, cache: 'public, max-age=300' })

async function sitemap_index() {
  const shards = to_shards(await sitemap_groups())
  const entries = shards.map((_, i) => `<sitemap><loc>${ORIGIN}/sitemaps/${i + 1}.xml</loc></sitemap>`).join('')
  return xml(`<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</sitemapindex>`)
}

async function sitemap_shard(n) {
  const slice = to_shards(await sitemap_groups())[n - 1]
  if (!slice) return { status: 404, type: 'text/plain', body: 'Not found', cache: 'no-store' }
  const rows = slice.map((u) => `<url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${esc(u.lastmod)}</lastmod>` : ''}</url>`).join('')
  return xml(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${rows}</urlset>`)
}

async function rss() {
  const [site, page] = await Promise.all([api('/public/site'), api('/public/posts?limit=20')])
  const items = page.items.map((p) => `<item><title>${esc(p.title)}</title><link>${ORIGIN}/posts/${esc(p.slug)}</link><guid>${ORIGIN}/posts/${esc(p.slug)}</guid><pubDate>${new Date(p.published_at).toUTCString()}</pubDate><description>${esc(p.excerpt)}</description></item>`).join('')
  return xml(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${esc(site.site_name)}</title><link>${ORIGIN}/</link><description>${esc(site.description)}</description>${items}</channel></rss>`, 'application/rss+xml')
}

let shell
async function html_shell() {
  shell ??= await readFile(join(DIST, 'index.html'), 'utf8')
  return shell
}

let bundle
async function server_bundle() {
  try { bundle ??= await import(pathToFileURL(SERVER_BUNDLE).href) } catch { bundle = null }
  return bundle
}

const escape_json = (value) => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, (c) => `\\u${c.charCodeAt(0).toString(16)}`)

/** Full page: React rendered on the server with seeded data, plus the seed so the browser hydrates without refetching. */
async function render_page(url, seed, head = '', status = 200, cache = 'public, max-age=30') {
  const template = await html_shell()
  const mod = await server_bundle()
  const markup = mod ? mod.render(url, seed) : ''
  const seed_script = Object.keys(seed).length ? `<script>window.__SEED__=${escape_json(seed)}</script>` : ''
  // Module scripts are deferred, so this inline seed runs before the app starts.
  const body = template.replace('<title>kbog</title>', head || '<title>kbog</title>').replace('<div id="root"></div>', `<div id="root">${markup}</div>${seed_script}`)
  return { status, type: 'text/html; charset=utf-8', body, cache }
}

const absolute = (url) => (typeof url === 'string' && url.startsWith('/') ? `${ORIGIN}${url}` : url)
const DEFAULT_IMAGE = `${ORIGIN}/favicon.svg`
const RSS_LINK = `<link rel="alternate" type="application/rss+xml" title="kbog" href="${ORIGIN}/rss.xml">`

/** Unique title, description, absolute canonical and Open Graph tags; the default image stands in when there is no cover. */
function page_head({ title, description, path, type = 'website', image, extra = '' }) {
  const url = `${ORIGIN}${path}`
  return `<title>${esc(title)}</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${esc(url)}">`
    + `<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">`
    + `<meta property="og:type" content="${type}"><meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(image ?? DEFAULT_IMAGE)}">${extra}${RSS_LINK}`
}

const NOINDEX = '<meta name="robots" content="noindex, nofollow">'
const PRIVATE_ROUTE = /^\/(search|login|register|verify|forgot|reset|account|saved|following|studio)(\/|$)/

async function private_page(pathname) {
  const template = await html_shell()
  const head = `<title>kbog</title>${NOINDEX}`
  return { status: 200, type: 'text/html; charset=utf-8', body: template.replace('<title>kbog</title>', head), cache: 'no-cache', pathname }
}

async function home_page() {
  const [site, categories, posts] = await Promise.all([
    api('/public/site'), api('/public/terms?kind=category&status=active&limit=12'), api('/public/posts'),
  ])
  return render_page('/', {
    [`${BASE}/public/site`]: site,
    [`${BASE}/public/terms?kind=category&status=active&limit=12`]: categories,
    [`${BASE}/public/posts`]: posts,
  }, page_head({ title: site.site_name, description: site.description, path: '/' }), 200, 'public, max-age=30')
}

/** Article pages: real 404 for missing posts, metadata, canonical link and the article itself rendered for crawlers. */
async function article_page(slug) {
  let post
  try {
    post = await api(`/public/posts/${encodeURIComponent(slug)}`)
  } catch (error) {
    if (error.status === 404) return render_page(`/posts/${encodeURIComponent(slug)}`, {}, '<title>Not found · kbog</title>', 404, 'no-store')
    throw error
  }
  const path = `/posts/${encodeURIComponent(post.slug)}`
  const json_ld = escape_json({
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: post.title, description: post.excerpt,
    datePublished: post.published_at, dateModified: post.live_updated_at ?? post.published_at,
    author: { '@type': 'Person', name: post.author?.display_name }, mainEntityOfPage: `${ORIGIN}${path}`,
    ...(post.cover && { image: absolute(post.cover.large_url) }),
  })
  const extra = `<meta property="article:published_time" content="${esc(post.published_at)}"><meta property="article:modified_time" content="${esc(post.live_updated_at ?? post.published_at)}"><script type="application/ld+json">${json_ld}</script>`
  const head = page_head({ title: `${post.title} · kbog`, description: post.excerpt, path, type: 'article', image: post.cover ? absolute(post.cover.large_url) : undefined, extra })
  return render_page(`/posts/${encodeURIComponent(slug)}`, { [`${BASE}/public/posts/${slug}`]: post }, head)
}

/** Author and taxonomy archives: real 404 for unknown ones, first page of articles rendered on the server. */
async function archive_page(pathname, entity_path, feed_query, describe) {
  let entity
  try {
    entity = await api(entity_path)
  } catch (error) {
    if (error.status === 404) return render_page(pathname, {}, '<title>Not found · kbog</title>', 404, 'no-store')
    throw error
  }
  const posts = await api(`/public/posts?${feed_query(entity)}`)
  const { title, description } = describe(entity)
  return render_page(pathname, { [`${BASE}${entity_path}`]: entity, [`${BASE}/public/posts?${feed_query(entity)}`]: posts }, page_head({ title, description, path: pathname }))
}

const author_page = (handle) => archive_page(`/authors/${encodeURIComponent(handle)}`, `/public/authors/${encodeURIComponent(handle)}`,
  (author) => `author_id=${encodeURIComponent(author.id)}`,
  (author) => ({ title: `${author.display_name} · kbog`, description: `Articles by ${author.display_name} (@${author.handle}).` }))

const term_page = (kind, slug) => archive_page(`/${kind === 'category' ? 'categories' : 'tags'}/${encodeURIComponent(slug)}`, `/public/terms/${kind}/${encodeURIComponent(slug)}`,
  (term) => `${kind === 'category' ? 'category_id' : 'tag_id'}=${encodeURIComponent(term.id)}`,
  (term) => ({ title: `${term.name} · kbog`, description: `Articles filed under ${term.name}.` }))

async function route(pathname) {
  if (pathname === '/rss.xml') return rss()
  if (pathname === '/sitemap.xml') return sitemap_index()
  const shard = /^\/sitemaps\/(\d+)\.xml$/.exec(pathname)
  if (shard) return sitemap_shard(Number(shard[1]))
  if (pathname === '/') return home_page()
  const article = /^\/posts\/([^/]+)$/.exec(pathname)
  if (article) return article_page(decodeURIComponent(article[1]))
  const author = /^\/authors\/([^/]+)$/.exec(pathname)
  if (author) return author_page(decodeURIComponent(author[1]))
  const term = /^\/(categories|tags)\/([^/]+)$/.exec(pathname)
  if (term) return term_page(term[1] === 'categories' ? 'category' : 'tag', decodeURIComponent(term[2]))
  if (PRIVATE_ROUTE.test(pathname)) return private_page(pathname)
  return undefined
}

async function serve_file(pathname) {
  const target = normalize(join(DIST, pathname))
  if (!target.startsWith(DIST)) return undefined
  try {
    if (!(await stat(target)).isFile()) return undefined
    const immutable = pathname.startsWith('/assets/')
    return { status: 200, type: TYPES[extname(target)] ?? 'application/octet-stream', body: await readFile(target), cache: immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=300' }
  } catch {
    return undefined
  }
}

createServer(async (request, response) => {
  try {
    const { pathname } = new URL(request.url ?? '/', ORIGIN)
    if (pathname.startsWith('/api/')) {
      response.writeHead(404).end()
      return
    }
    const result = (await route(pathname)) ?? (await serve_file(pathname)) ?? { status: 200, type: 'text/html; charset=utf-8', body: await html_shell(), cache: 'no-cache' }
    response.writeHead(result.status, { 'Content-Type': result.type, 'Cache-Control': result.cache, ...SECURITY_HEADERS }).end(result.body)
  } catch (error) {
    const status = error.status === 503 ? 503 : 502
    response.writeHead(status, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store', ...SECURITY_HEADERS, ...(status === 503 && { 'Retry-After': '30' }) }).end('Temporarily unavailable')
  }
}).listen(PORT, () => process.stdout.write(`renderer on :${PORT}\n`))
