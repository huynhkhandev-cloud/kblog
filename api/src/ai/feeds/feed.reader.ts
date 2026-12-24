export interface NewsItem {
  readonly title: string;
  readonly link: string;
  readonly summary: string;
  readonly source: string;
}

const MAX_BYTES = 1_000_000;
const TIMEOUT_MS = 15_000;
const MAX_ITEMS_PER_FEED = 15;

const ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decode(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&([a-z]+);/gi, (whole, name: string) => ENTITIES[name.toLowerCase()] ?? whole);
}

const strip_tags = (html: string): string => decode(html).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

function tag_text(block: string, tag: string): string {
  const match = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i').exec(block);
  return match?.[1] ? strip_tags(match[1]) : '';
}

function link_of(block: string): string {
  const plain = tag_text(block, 'link');
  if (/^https?:\/\//.test(plain)) return plain;
  const href = /<link[^>]*href=["']([^"']+)["']/i.exec(block)?.[1];
  return href ? decode(href) : '';
}

/** Reads RSS 2.0 and Atom. Feed text is untrusted: only plain text and http(s) links come out. */
export function parse_feed(xml: string, source: string): NewsItem[] {
  const blocks = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) ?? [];
  const items: NewsItem[] = [];
  for (const block of blocks.slice(0, MAX_ITEMS_PER_FEED)) {
    const title = tag_text(block, 'title').slice(0, 200);
    const link = link_of(block);
    if (!title || !/^https?:\/\//.test(link)) continue;
    const summary = (tag_text(block, 'description') || tag_text(block, 'summary') || tag_text(block, 'content')).slice(0, 600);
    items.push({ title, link, summary, source });
  }
  return items;
}

export async function read_feed(url: string): Promise<NewsItem[]> {
  const response = await fetch(url, { headers: { 'User-Agent': 'kbog-ai/1.0', Accept: 'application/rss+xml, application/atom+xml, text/xml' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`feed answered with status ${response.status}`);
  const body = await response.text();
  if (body.length > MAX_BYTES) throw new Error('feed is too large');
  return parse_feed(body, new URL(url).hostname);
}
