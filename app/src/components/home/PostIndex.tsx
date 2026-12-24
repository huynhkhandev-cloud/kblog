import { useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import type { PostCard } from '../../lib/api.types'
import { AiBadge } from '../AiBadge'
import { CoAuthor } from '../CoAuthor'
import { useI18n } from '../../lib/i18n'

const hue_of = (text: string): number => [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 360, 7)

/**
 * The rest of the stories as a table of contents in large type. Pointing at a row dims the others
 * and a small preview follows the pointer. The preview is one element outside the rows, positioned
 * through two CSS variables, so moving the mouse never re-renders.
 */
export function PostIndex({ posts }: { posts: readonly PostCard[] }) {
  const { t, date } = useI18n()
  const peek = useRef<HTMLDivElement>(null)
  const frame = useRef(0)
  const [active, set_active] = useState<PostCard>()

  const follow = (x: number, y: number) => {
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      peek.current?.style.setProperty('--mx', `${x}px`)
      peek.current?.style.setProperty('--my', `${y}px`)
    })
  }
  const focus_row = (post: PostCard, element: HTMLElement) => {
    const box = element.getBoundingClientRect()
    follow(box.left + box.width * 0.55, box.top + box.height * 0.5)
    set_active(post)
  }

  return (
    <div className="idx-wrap" onPointerMove={(event) => follow(event.clientX, event.clientY)} onPointerLeave={() => set_active(undefined)}>
      <ol className="idx">
        {posts.map((post, index) => (
          <li key={post.id} className="idx-row" onPointerEnter={() => set_active(post)} onFocus={(event) => focus_row(post, event.currentTarget)} onBlur={() => set_active(undefined)}>
            <span className="idx-no" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            <div className="idx-main">
              <h3><Link to={`/posts/${post.slug}`}>{post.title}</Link></h3>
              <p className="idx-excerpt muted">{post.excerpt}</p>
            </div>
            <div className="idx-meta meta">
              <Link className="chip" to={`/categories/${post.category.slug}`}>{post.category.name}</Link>
              <span><Link to={`/authors/${post.author.handle}`}>{post.author.display_name}</Link><AiBadge author={post.author} /><CoAuthor post={post} /></span>
              <time dateTime={post.published_at}>{date(post.published_at)}</time>
            </div>
          </li>
        ))}
      </ol>
      <div ref={peek} className="peek lg lg-strong" data-on={active ? '' : undefined} aria-hidden="true" style={{ '--hue': hue_of(active?.category.name ?? '') } as CSSProperties}>
        {active?.cover ? <img src={active.cover.small_url} alt="" width={active.cover.small.width} height={active.cover.small.height} /> : <span className="peek-art" />}
        <p>{active?.excerpt}</p>
        <small>{t('common.likes', { n: active?.like_count ?? 0 })} · {t('common.comments', { n: active?.comment_count ?? 0 })}</small>
      </div>
    </div>
  )
}
