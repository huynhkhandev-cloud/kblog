import { Link } from 'react-router'
import { AiBadge } from '../AiBadge'
import { format_date } from '../PostCard'
import type { PostCard } from '../../lib/api.types'

/** The newest posts on a rail that slides sideways while the page scrolls down. Flat list below 860px. */
export function Rail({ posts }: { posts: readonly PostCard[] }) {
  return (
    <section className="pin rail-pin" aria-labelledby="rail-title">
      <div className="pin-stage rail-stage">
        <div className="rail-head"><h2 id="rail-title">Fresh off the press</h2><span className="muted">keep scrolling</span></div>
        <ol className="rail-track">
          {posts.map((post, index) => (
            <li key={post.id} className="rail-card lg lg-strong">
              <span className="rail-no" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
              {post.cover && <img src={post.cover.small_url} alt={post.cover.alt} width={post.cover.small.width} height={post.cover.small.height} loading="lazy" />}
              <div className="rail-body">
                <Link className="chip" to={`/categories/${post.category.slug}`}>{post.category.name}</Link>
                <h3><Link to={`/posts/${post.slug}`}>{post.title}</Link></h3>
                <p className="muted">{post.excerpt}</p>
                <div className="meta">
                  <Link to={`/authors/${post.author.handle}`}>{post.author.display_name}</Link><AiBadge author={post.author} />
                  <time dateTime={post.published_at}>{format_date(post.published_at)}</time>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
