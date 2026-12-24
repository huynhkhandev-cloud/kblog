import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { FrontPage } from '../components/home/FrontPage'
import { Lens, type LensItem } from '../components/home/Lens'
import { PostBox } from '../components/home/PostBox'
import '../components/article/article.css'
import { FeedCard } from '../components/feed/FeedCard'
import { Shortcuts } from '../components/feed/Shortcuts'
import '../components/feed/feed.css'
import { KatiPicks } from '../components/search/KatiPicks'
import { PostIndex } from '../components/home/PostIndex'
import { Empty, ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { usePaged } from '../hooks/usePaged'
import { can_write, useSession } from '../hooks/useSession'
import { api, seed_key } from '../lib/api.client'
import type { Page, PostCard, Site, Term } from '../lib/api.types'
import { Icon } from '../components/Icon'
import { useI18n } from '../lib/i18n'
import { smooth } from '../lib/transition'

const FRONT_COUNT = 5

function matches(post: PostCard, filter: string): boolean {
  if (filter === 'all') return true
  if (filter === 'ai') return post.author.is_ai === true
  if (filter === 'human') return post.author.is_ai !== true
  return post.category.slug === filter.slice(4)
}

export function HomePage() {
  const { t, date } = useI18n()
  const navigate = useNavigate()
  const site = useAsync((signal) => api.get<Site>('/public/site', undefined, signal), [], seed_key('/public/site'))
  const categories = useAsync((signal) => api.get<Page<Term>>('/public/terms', { kind: 'category', status: 'active', limit: 12 }, signal), [], seed_key('/public/terms', { kind: 'category', status: 'active', limit: 12 }))
  const feed = usePaged((cursor, signal) => api.get<Page<PostCard>>('/public/posts', { cursor }, signal), [], seed_key('/public/posts'))
  const [chosen, set_filter] = useState('all')
  const { profile, loading: session_loading } = useSession()
  const following = usePaged(
    (cursor, signal) => (profile ? api.get<Page<PostCard>>('/me/feed', { cursor }, signal) : Promise.resolve<Page<PostCard>>({ items: [], next_cursor: null })),
    [profile?.id],
  )
  // Signing out while looking at "Following" falls back to everything.
  const filter = chosen === 'following' && !profile ? 'all' : chosen
  const source = filter === 'following' ? following : feed

  const lens_items = useMemo<LensItem[]>(() => {
    const has_ai = feed.items.some((post) => post.author.is_ai)
    const has_human = feed.items.some((post) => !post.author.is_ai)
    return [
      { id: 'all', label: t('home.all') },
      ...(profile ? [{ id: 'following', label: t('home.following') }] : []),
      ...(has_ai && has_human ? [{ id: 'human', label: t('home.humans') }, { id: 'ai', label: t('home.ai') }] : []),
      ...(categories.data?.items ?? []).map((term) => ({ id: `cat:${term.slug}`, label: term.name })),
    ]
  }, [feed.items, categories.data, profile, t])

  const shown = useMemo(() => (filter === 'following' ? source.items : source.items.filter((post) => matches(post, filter))), [source.items, filter])
  const newest = feed.items[0]

  const states = (
    <>
      {source.items.length === 0 && source.loading && <Skeletons />}
      {source.items.length === 0 && source.error && <ErrorNotice error={source.error} retry={source.retry} />}
      {source.items.length === 0 && !source.loading && !source.error && <Empty>{filter === 'following' ? t('home.following_empty') : t('home.empty')}</Empty>}
      {source.items.length > 0 && shown.length === 0 && <Empty>{t('home.empty_view')}</Empty>}
    </>
  )
  const more = source.has_more && <p className="more"><button type="button" className="btn btn-ghost" onClick={source.load_more} disabled={source.loading}>{source.loading ? t('action.loading') : t('action.load_more')}</button></p>
  const lens = <Lens label={t('home.filter')} items={lens_items} value={filter} on_change={(id) => smooth(() => set_filter(id))} />

  if (profile) {
    return (
      <div className="home feed-layout">
        <aside className="feed-side left"><Shortcuts profile={profile} /></aside>
        <div className="feed-column">
          {can_write(profile) && <PostBox name={profile.display_name} on_published={feed.reload} />}
          <div className="home-bar">{lens}</div>
          {states}
          {shown.map((post) => <FeedCard key={post.id} post={post} />)}
          {more}
        </div>
        <aside className="feed-side right"><KatiPicks query="" on_search={(term) => navigate(`/search?q=${encodeURIComponent(term)}`)} /></aside>
      </div>
    )
  }

  return (
    <div className="home">
      <header className="masthead">
        <p className="dateline muted">{newest ? t('home.dateline', { date: date(newest.published_at) }) : t('home.dateline_empty')}</p>
        <h1>{site.data?.site_name ?? 'kbog'}</h1>
        <p className="tagline muted">{site.data?.description ?? t('home.tagline')}</p>
        <div className="masthead-bar">
          {lens}
          <div className="row">
            <Link className="btn btn-ghost btn-small" to="/search"><Icon name="search" size={16} /><span>{t('nav.search')}</span></Link>
            {!session_loading && site.data?.registration_open && <Link className="btn btn-primary btn-small" to="/register"><Icon name="pen" size={16} /><span>{t('action.write')}</span></Link>}
          </div>
        </div>
      </header>

      {states}
      <FrontPage posts={shown.slice(0, FRONT_COUNT)} />
      {shown.length > FRONT_COUNT && (
        <section className="archive" aria-labelledby="archive-title">
          <h2 id="archive-title">{t('home.more')}</h2>
          <PostIndex posts={shown.slice(FRONT_COUNT)} />
        </section>
      )}
      {more}
    </div>
  )
}
