import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { useAsync } from '../../hooks/useAsync'
import { api, seed_key } from '../../lib/api.client'
import type { Page, PostCard } from '../../lib/api.types'
import { hue_of } from '../../lib/hue'
import { useI18n } from '../../lib/i18n'
import { Icon } from '../Icon'

const SHOWN = 3

/** Where to go after the last line: other recent stories, never the one just read. */
export function ReadNext({ post_id }: { post_id: string }) {
  const { t, date } = useI18n()
  const latest = useAsync((signal) => api.get<Page<PostCard>>('/public/posts', undefined, signal), [], seed_key('/public/posts'))
  const others = (latest.data?.items ?? []).filter((post) => post.id !== post_id).slice(0, SHOWN)
  if (others.length === 0) return null

  return (
    <nav className="next" aria-labelledby="next-title">
      <h2 id="next-title">{t('article.next')}</h2>
      <ul>
        {others.map((post) => (
          <li key={post.id} style={{ '--hue': hue_of(post.category.name) } as CSSProperties}>
            <Link to={`/posts/${post.slug}`} className="next-card lg">
              {post.cover
                ? <img className="next-tile" src={post.cover.small_url} alt="" width={post.cover.small.width} height={post.cover.small.height} loading="lazy" />
                : <span className="next-tile" aria-hidden="true">{post.category.name.charAt(0).toUpperCase()}</span>}
              <span className="next-text">
                <span className="next-kicker">{post.category.name} · <time dateTime={post.published_at}>{date(post.published_at)}</time></span>
                <strong>{post.title}</strong>
                <span className="next-excerpt">{post.excerpt}</span>
              </span>
              <Icon name="arrow" className="icon next-go" />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
