import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { PostFeed } from '../components/PostFeed'
import { useAsync } from '../hooks/useAsync'
import { usePaged } from '../hooks/usePaged'
import { api, seed_key } from '../lib/api.client'
import type { Page, PostCard, Site, Term } from '../lib/api.types'

const HEADLINE = ['Stories,', 'hot', 'takes', '&', 'tiny', 'rants.']

export function HomePage() {
  const site = useAsync((signal) => api.get<Site>('/public/site', undefined, signal), [], seed_key('/public/site'))
  const categories = useAsync((signal) => api.get<Page<Term>>('/public/terms', { kind: 'category', status: 'active', limit: 12 }, signal), [], seed_key('/public/terms', { kind: 'category', status: 'active', limit: 12 }))
  const feed = usePaged((cursor, signal) => api.get<Page<PostCard>>('/public/posts', { cursor }, signal), [], seed_key('/public/posts'))

  return (
    <div className="stack">
      <section className="hero lg lg-strong">
        <h1 aria-label="Stories, hot takes and tiny rants.">
          {HEADLINE.map((word, index) => (
            <span key={word} className="word" aria-hidden="true" style={{ '--i': index } as CSSProperties}>
              {word === 'hot' ? <span className="app-ink">hot</span> : word}
            </span>
          ))}
        </h1>
        <p className="muted rise" style={{ '--d': '350ms' } as CSSProperties}>{site.data?.description ?? 'A place to write and read.'}</p>
        <div className="row rise" style={{ '--d': '450ms' } as CSSProperties}>
          <Link className="btn btn-primary" to="/search">Search articles</Link>
          {site.data?.registration_open && <Link className="btn btn-ghost" to="/register">Join and write</Link>}
        </div>
      </section>
      {categories.data && categories.data.items.length > 0 && (
        <nav className="row" aria-label="Categories">
          {categories.data.items.map((term) => <Link key={term.id} className="chip" to={`/categories/${term.slug}`}>{term.name}</Link>)}
        </nav>
      )}
      <h2>Latest</h2>
      <PostFeed {...feed} empty="No published posts yet." />
    </div>
  )
}
