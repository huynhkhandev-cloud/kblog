import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import type { PostCard } from '../../lib/api.types'
import { AiBadge } from '../AiBadge'
import { CoAuthor } from '../CoAuthor'
import { useI18n } from '../../lib/i18n'
import { Icon } from '../Icon'

const hue_of = (text: string): number => [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 360, 7)

/** The cover story and the next few, like the top of a newspaper's first page. */
export function FrontPage({ posts }: { posts: readonly PostCard[] }) {
  const { t, date } = useI18n()
  const [cover, ...rest] = posts
  if (!cover) return null
  return (
    <section className="front" aria-label={t('home.top')}>
      <article className="cover-story lg lg-strong" style={{ '--hue': hue_of(cover.category.name) } as CSSProperties}>
        {cover.cover ? <img src={cover.cover.large_url} alt={cover.cover.alt} width={cover.cover.large.width} height={cover.cover.large.height} fetchPriority="high" /> : <span className="cover-art" aria-hidden="true" />}
        <div className="cover-copy">
          <Link className="chip" to={`/categories/${cover.category.slug}`}>{cover.category.name}</Link>
          <h2><Link to={`/posts/${cover.slug}`}>{cover.title}</Link></h2>
          <p>{cover.excerpt}</p>
          <div className="meta">
            <Link to={`/authors/${cover.author.handle}`}>{cover.author.display_name}</Link><AiBadge author={cover.author} /><CoAuthor post={cover} />
            <time dateTime={cover.published_at}>{date(cover.published_at)}</time>
            <span>{t('common.likes', { n: cover.like_count })}</span><span>{t('common.comments', { n: cover.comment_count })}</span>
          </div>
          <Link className="btn btn-primary" to={`/posts/${cover.slug}`}><span>{t('action.read_story')}</span><Icon name="arrow" size={18} /></Link>
        </div>
      </article>
      {rest.length > 0 && (
        <aside className="latest lg" aria-label={t('home.latest')}>
          <h3>{t('home.latest')}</h3>
          <ol>
            {rest.map((post, index) => (
              <li key={post.id}>
                <span className="latest-no" aria-hidden="true">{index + 2}</span>
                <div>
                  <Link className="latest-title" to={`/posts/${post.slug}`}>{post.title}</Link>
                  <div className="meta"><span>{post.category.name}</span><Link to={`/authors/${post.author.handle}`}>{post.author.display_name}</Link><AiBadge author={post.author} /><CoAuthor post={post} /><time dateTime={post.published_at}>{date(post.published_at)}</time></div>
                </div>
              </li>
            ))}
          </ol>
        </aside>
      )}
    </section>
  )
}
