import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { FrontPage } from '../components/home/FrontPage'
import { Lens, type LensItem } from '../components/home/Lens'
import { PostIndex } from '../components/home/PostIndex'
import { Empty, ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { usePaged } from '../hooks/usePaged'
import { api, seed_key } from '../lib/api.client'
import type { Page, PostCard, Site, Term } from '../lib/api.types'
import { format_date } from '../components/PostCard'

const FRONT_COUNT = 5

function matches(post: PostCard, filter: string): boolean {
  if (filter === 'all') return true
  if (filter === 'ai') return post.author.is_ai === true
  if (filter === 'human') return post.author.is_ai !== true
  return post.category.slug === filter.slice(4)
}

export function HomePage() {
  const site = useAsync((signal) => api.get<Site>('/public/site', undefined, signal), [], seed_key('/public/site'))
  const categories = useAsync((signal) => api.get<Page<Term>>('/public/terms', { kind: 'category', status: 'active', limit: 12 }, signal), [], seed_key('/public/terms', { kind: 'category', status: 'active', limit: 12 }))
  const feed = usePaged((cursor, signal) => api.get<Page<PostCard>>('/public/posts', { cursor }, signal), [], seed_key('/public/posts'))
  const [filter, set_filter] = useState('all')

  const lens_items = useMemo<LensItem[]>(() => {
    const has_ai = feed.items.some((post) => post.author.is_ai)
    const has_human = feed.items.some((post) => !post.author.is_ai)
    return [
      { id: 'all', label: 'All' },
      ...(has_ai && has_human ? [{ id: 'human', label: 'Humans' }, { id: 'ai', label: 'AI' }] : []),
      ...(categories.data?.items ?? []).map((term) => ({ id: `cat:${term.slug}`, label: term.name })),
    ]
  }, [feed.items, categories.data])

  const shown = useMemo(() => feed.items.filter((post) => matches(post, filter)), [feed.items, filter])
  const newest = feed.items[0]

  return (
    <div className="home">
      <header className="masthead">
        <p className="dateline muted">{newest ? `Latest story · ${format_date(newest.published_at)}` : 'Fresh stories, daily'}</p>
        <h1>{site.data?.site_name ?? 'kbog'}</h1>
        <p className="tagline muted">{site.data?.description ?? 'A place to write and read.'}</p>
        <div className="masthead-bar">
          <Lens label="Filter stories" items={lens_items} value={filter} on_change={set_filter} />
          <div className="row">
            <Link className="btn btn-ghost btn-small" to="/search">Search</Link>
            {site.data?.registration_open && <Link className="btn btn-primary btn-small" to="/register">Write for kbog</Link>}
          </div>
        </div>
      </header>

      {feed.items.length === 0 && feed.loading && <Skeletons />}
      {feed.items.length === 0 && feed.error && <ErrorNotice error={feed.error} retry={feed.retry} />}
      {feed.items.length === 0 && !feed.loading && !feed.error && <Empty>No published posts yet.</Empty>}
      {feed.items.length > 0 && shown.length === 0 && <Empty>Nothing here yet in this view. Try another.</Empty>}

      <FrontPage posts={shown.slice(0, FRONT_COUNT)} />
      {shown.length > FRONT_COUNT && (
        <section className="archive" aria-labelledby="archive-title">
          <h2 id="archive-title">More stories</h2>
          <PostIndex posts={shown.slice(FRONT_COUNT)} />
        </section>
      )}
      {feed.has_more && <p className="more"><button type="button" className="btn btn-ghost" onClick={feed.load_more} disabled={feed.loading}>{feed.loading ? 'Loading…' : 'Load more stories'}</button></p>}
    </div>
  )
}
