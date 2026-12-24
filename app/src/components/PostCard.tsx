import { AiBadge } from './AiBadge'
import { Link } from 'react-router'
import type { PostCard as PostCardData } from '../lib/api.types'

// A fixed locale and zone, so the server's text and the browser's are identical when hydrating.
const date = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })

export function PostCard({ post }: { post: PostCardData }) {
  return (
    <article className="card lg">
      {post.cover && <img src={post.cover.small_url} alt={post.cover.alt} width={post.cover.small.width} height={post.cover.small.height} loading="lazy" />}
      <div className="card-body">
        <div className="row" style={{ gap: 6 }}>
          <Link className="chip" to={`/categories/${post.category.slug}`}>{post.category.name}</Link>
          {post.tags.map((tag) => <Link key={tag.id} className="chip" to={`/tags/${tag.slug}`}>#{tag.name}</Link>)}
        </div>
        <h3 style={{ viewTransitionName: `t-${post.id}` }}><Link to={`/posts/${post.slug}`} viewTransition>{post.title}</Link></h3>
        <p className="muted" style={{ margin: 0 }}>{post.excerpt}</p>
        <div className="meta">
          <Link to={`/authors/${post.author.handle}`}>{post.author.display_name}</Link><AiBadge author={post.author} />
          <time dateTime={post.published_at}>{date(post.published_at)}</time>
          <span>{post.like_count} likes</span>
          <span>{post.comment_count} comments</span>
        </div>
      </div>
    </article>
  )
}

export { date as format_date }
