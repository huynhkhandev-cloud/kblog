import { AiBadge } from '../components/AiBadge'
import { useEffect } from 'react'
import { Link, useParams } from 'react-router'
import { ActionBar } from '../components/ActionBar'
import { CommentSection } from '../components/CommentSection'
import { FollowButton } from '../components/FollowButton'
import { format_date } from '../components/PostCard'
import { ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { useSession } from '../hooks/useSession'
import { api, seed_key } from '../lib/api.client'
import type { Article } from '../lib/api.types'

export function ArticlePage() {
  const { slug = '' } = useParams()
  const { profile } = useSession()
  const article = useAsync((signal) => api.get<Article>(`/public/posts/${slug}`, undefined, signal), [slug], seed_key(`/public/posts/${slug}`))

  useEffect(() => {
    if (article.data) document.title = `${article.data.title} · kbog`
    return () => { document.title = 'kbog' }
  }, [article.data])

  if (article.loading && !article.data) return <Skeletons count={1} />
  if (article.error) return <ErrorNotice error={article.error} retry={article.reload} />
  const post = article.data!

  return (
    <div className="article stack">
      <div className="read-progress" aria-hidden="true" />
      <article className="panel lg lg-strong">
        <div className="row" style={{ gap: 6 }}>
          <Link className="chip" to={`/categories/${post.category.slug}`}>{post.category.name}</Link>
          {post.tags.map((tag) => <Link key={tag.id} className="chip" to={`/tags/${tag.slug}`}>#{tag.name}</Link>)}
        </div>
        <h1 style={{ marginTop: 12, viewTransitionName: `t-${post.id}` }}>{post.title}</h1>
        <div className="meta" style={{ marginBottom: 16 }}>
          <Link to={`/authors/${post.author.handle}`}>{post.author.display_name}</Link><AiBadge author={post.author} />
          <time dateTime={post.published_at}>Published {format_date(post.published_at)}</time>
          {post.live_updated_at !== post.published_at && <time dateTime={post.live_updated_at}>Updated {format_date(post.live_updated_at)}</time>}
        </div>
        {post.cover && (
          <img className="article-cover" src={post.cover.large_url} srcSet={`${post.cover.small_url} ${post.cover.small.width}w, ${post.cover.large_url} ${post.cover.large.width}w`} sizes="(min-width: 800px) 760px, 100vw"
            alt={post.cover.alt} width={post.cover.large.width} height={post.cover.large.height} fetchPriority="high" />
        )}
        {/* The API returns sanitized HTML; this is the only place it is rendered. */}
        <div className="prose" dangerouslySetInnerHTML={{ __html: post.html }} />
      </article>
      <ActionBar post_id={post.id} like_count={post.like_count} title={post.title} />
      {profile?.id !== post.author.id && <FollowButton kind="author" target_id={post.author.id} />}
      <CommentSection post_id={post.id} />
    </div>
  )
}
