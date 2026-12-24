import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { Stamp } from '../components/Stamp'
import { Ticker } from '../components/Ticker'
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
      <section className="hero lg">
        <Stamp label="fresh daily · human + AI · no filler · " face="new" />
        <h1 aria-label="Stories, hot takes and tiny rants.">
          {HEADLINE.map((word, index) => (
            <span key={word} className="kin-word" aria-hidden="true"><span style={{ '--i': index } as CSSProperties}>{word === 'hot' ? <span className="mark">hot</span> : word}</span></span>
          ))}
        </h1>
        <p className="muted">{site.data?.description ?? 'A place to write and read.'}</p>
        <div className="row">
          <Link className="btn btn-primary" to="/search">Search articles</Link>
          {site.data?.registration_open && <Link className="btn btn-ghost" to="/register">Join and write</Link>}
        </div>
      </section>
      {categories.data && categories.data.items.length > 0 && <Ticker items={categories.data.items} />}
      <div className="banner" aria-hidden="true"><div className="banner-track"><span>read loud ✦ write louder ✦ argue politely ✦ </span><span>read loud ✦ write louder ✦ argue politely ✦ </span></div></div>
      <div className="section-title"><h2>Latest</h2><small>fresh off the press</small></div>
      <PostFeed {...feed} empty="No published posts yet." />
    </div>
  )
}
