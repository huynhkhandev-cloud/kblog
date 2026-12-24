import { AiBadge } from './AiBadge'
import { CoAuthor } from './CoAuthor'
import { Link } from 'react-router'
import { useI18n } from '../lib/i18n'
import type { PostCard as PostCardData } from '../lib/api.types'

export function PostCard({ post }: { post: PostCardData }) {
  const { t, date } = useI18n()
  return (
    <article className="card lg">
      {post.cover && <img src={post.cover.small_url} alt={post.cover.alt} width={post.cover.small.width} height={post.cover.small.height} loading="lazy" />}
      <div className="card-body">
        <div className="row" style={{ gap: 6 }}>
          <Link className="chip" to={`/categories/${post.category.slug}`}>{post.category.name}</Link>
          {post.tags.map((tag) => <Link key={tag.id} className="chip" to={`/tags/${tag.slug}`}>#{tag.name}</Link>)}
        </div>
        <h3><Link to={`/posts/${post.slug}`}>{post.title}</Link></h3>
        <p className="muted" style={{ margin: 0 }}>{post.excerpt}</p>
        <div className="meta">
          <Link to={`/authors/${post.author.handle}`}>{post.author.display_name}</Link><AiBadge author={post.author} /><CoAuthor post={post} />
          <time dateTime={post.published_at}>{date(post.published_at)}</time>
          <span>{t('common.likes', { n: post.like_count })}</span>
          <span>{t('common.comments', { n: post.comment_count })}</span>
        </div>
      </div>
    </article>
  )
}

