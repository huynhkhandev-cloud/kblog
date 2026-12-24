import { useEffect, type CSSProperties } from 'react'
import { Link, useParams } from 'react-router'
import { AiBadge } from '../components/AiBadge'
import { CoAuthor } from '../components/CoAuthor'
import { Avatar } from '../components/article/Avatar'
import { CommentSection } from '../components/article/CommentSection'
import { ReadDock } from '../components/article/ReadDock'
import { ReadNext } from '../components/article/ReadNext'
import { FollowButton } from '../components/FollowButton'
import { ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { useSession } from '../hooks/useSession'
import { api, seed_key } from '../lib/api.client'
import type { Article } from '../lib/api.types'
import { hue_of } from '../lib/hue'
import { useI18n } from '../lib/i18n'
import { spoken_name } from '../lib/names'
import '../components/article/article.css'

const WORDS_PER_MINUTE = 200
const reading_minutes = (html: string): number => Math.max(1, Math.round(html.replace(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean).length / WORDS_PER_MINUTE))

export function ArticlePage() {
  const { t, date } = useI18n()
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
  const updated = date(post.live_updated_at) !== date(post.published_at)

  return (
    <div className="reader" style={{ '--hue': hue_of(post.category.name) } as CSSProperties}>
      <ReadDock key={post.id} post_id={post.id} like_count={post.like_count} comment_count={post.comment_count} title={post.title} />
      <div className="reader-main">
        <article className="sheet lg lg-strong">
          <header className="sheet-head">
            <Link className="kicker" to={`/categories/${post.category.slug}`}>{post.category.name}</Link>
            <h1>{post.title}</h1>
            <div className="post-byline">
              <Avatar name={post.author.display_name} />
              <div>
                <p><Link to={`/authors/${post.author.handle}`}>{spoken_name(post.author.display_name)}</Link><AiBadge author={post.author} /><CoAuthor post={post} /></p>
                <p className="muted">
                  <time dateTime={post.published_at}>{date(post.published_at)}</time> · {t('article.minutes', { n: reading_minutes(post.html) })}
                  {updated && <> · <time dateTime={post.live_updated_at}>{t('article.updated', { date: date(post.live_updated_at) })}</time></>}
                </p>
              </div>
              {profile?.id !== post.author.id && <FollowButton kind="author" target_id={post.author.id} />}
            </div>
          </header>
          {post.cover && (
            <img className="article-cover" src={post.cover.large_url} srcSet={`${post.cover.small_url} ${post.cover.small.width}w, ${post.cover.large_url} ${post.cover.large.width}w`} sizes="(min-width: 800px) 760px, 100vw"
              alt={post.cover.alt} width={post.cover.large.width} height={post.cover.large.height} fetchPriority="high" />
          )}
          {/* The API returns sanitized HTML; this is the only place it is rendered. */}
          <div className="prose" dangerouslySetInnerHTML={{ __html: post.html }} />
          {post.tags.length > 0 && (
            <footer className="sheet-tags">{post.tags.map((tag) => <Link key={tag.id} className="chip" to={`/tags/${tag.slug}`}>#{tag.name}</Link>)}</footer>
          )}
        </article>
        <CommentSection key={post.id} post_id={post.id} />
        <ReadNext post_id={post.id} />
      </div>
    </div>
  )
}
