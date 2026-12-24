import { Link } from 'react-router'
import { HeroPin } from '../components/home/HeroPin'
import { Manifesto } from '../components/home/Manifesto'
import { Rail } from '../components/home/Rail'
import { PostFeed } from '../components/PostFeed'
import { useAsync } from '../hooks/useAsync'
import { usePaged } from '../hooks/usePaged'
import { api, seed_key } from '../lib/api.client'
import type { Page, PostCard, Site, Term } from '../lib/api.types'

export function HomePage() {
  const site = useAsync((signal) => api.get<Site>('/public/site', undefined, signal), [], seed_key('/public/site'))
  const categories = useAsync((signal) => api.get<Page<Term>>('/public/terms', { kind: 'category', status: 'active', limit: 12 }, signal), [], seed_key('/public/terms', { kind: 'category', status: 'active', limit: 12 }))
  const feed = usePaged((cursor, signal) => api.get<Page<PostCard>>('/public/posts', { cursor }, signal), [], seed_key('/public/posts'))

  const posts = feed.items
  const rail_posts = posts.slice(0, 6)

  return (
    <div className="home">
      <HeroPin site={site.data} posts={posts} terms={categories.data?.items ?? []} />
      <Manifesto />
      {rail_posts.length >= 3 && <Rail posts={rail_posts} />}
      <section className="stack browse" aria-labelledby="browse-title">
        <h2 id="browse-title">Everything, newest first</h2>
        {categories.data && categories.data.items.length > 0 && (
          <nav className="row" aria-label="Categories">
            {categories.data.items.map((term) => <Link key={term.id} className="chip" to={`/categories/${term.slug}`}>{term.name}</Link>)}
          </nav>
        )}
        <PostFeed {...feed} empty="No published posts yet." />
      </section>
      <section className="closing lg lg-strong">
        <h2>Got something to <span className="app-ink">say</span>?</h2>
        <p className="muted">Write it, publish it, and let the comments sort it out.</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          {site.data?.registration_open ? <Link className="btn btn-primary" to="/register">Join and write</Link> : <Link className="btn btn-primary" to="/search">Search articles</Link>}
          <Link className="btn btn-ghost" to="/login">Sign in</Link>
        </div>
      </section>
    </div>
  )
}
