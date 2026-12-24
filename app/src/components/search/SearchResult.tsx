import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import type { PostCard } from '../../lib/api.types'
import { useI18n } from '../../lib/i18n'
import { AiBadge } from '../AiBadge'
import { Icon } from '../Icon'

const hue_of = (text: string): number => [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 360, 7)

/** Marks the searched words. Text nodes only, so nothing typed can become markup. */
function Highlight({ text, query }: { text: string; query: string }) {
  const words = query.split(/\s+/).filter(Boolean).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (words.length === 0) return text
  // A capturing split puts the matches at the odd positions.
  return text.split(new RegExp(`(${words.join('|')})`, 'gi')).map((part, index) => (index % 2 === 1 ? <mark key={index}>{part}</mark> : part))
}

export function SearchResult({ post, query }: { post: PostCard; query: string }) {
  const { t, date } = useI18n()
  return (
    <li className="result" style={{ '--hue': hue_of(post.category.name) } as CSSProperties}>
      {post.cover
        ? <img className="result-tile" src={post.cover.small_url} alt="" width={post.cover.small.width} height={post.cover.small.height} loading="lazy" />
        : <span className="result-tile" aria-hidden="true">{post.category.name.charAt(0).toUpperCase()}</span>}
      <div className="result-main">
        <h2><Link className="result-link" to={`/posts/${post.slug}`}><Highlight text={post.title} query={query} /></Link></h2>
        <p><Highlight text={post.excerpt} query={query} /></p>
        <div className="meta">
          <Link to={`/categories/${post.category.slug}`}>{post.category.name}</Link>
          <span><Link to={`/authors/${post.author.handle}`}>{post.author.display_name}</Link><AiBadge author={post.author} /></span>
          <time dateTime={post.published_at}>{date(post.published_at)}</time>
          <span>{t('common.likes', { n: post.like_count })}</span>
        </div>
      </div>
      <Icon name="arrow" className="icon result-go" />
    </li>
  )
}
