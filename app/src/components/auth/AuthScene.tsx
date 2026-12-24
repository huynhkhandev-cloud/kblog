import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { useAsync } from '../../hooks/useAsync'
import { api, seed_key } from '../../lib/api.client'
import type { Page, PostCard } from '../../lib/api.types'
import { useI18n } from '../../lib/i18n'
import { Icon, type IconName } from '../Icon'

export interface BylineDraft { name: string; handle: string }
type SceneKind = 'login' | 'register' | 'mail' | 'key'

const hue_of = (text: string): number => [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 360, 7)

/** Real latest stories as notes left on the desk. */
function Notes() {
  const posts = useAsync((signal) => api.get<Page<PostCard>>('/public/posts', undefined, signal), [], seed_key('/public/posts'))
  return (
    <ul className="desk-notes">
      {(posts.data?.items ?? []).slice(0, 3).map((post, index) => (
        <li key={post.id} style={{ '--i': index, '--hue': hue_of(post.category.name) } as CSSProperties}>
          <Link className="desk-note lg" to={`/posts/${post.slug}`} tabIndex={-1}>
            <span className="desk-tile">{post.category.name.charAt(0).toUpperCase()}</span>
            <span><small>{post.category.name}</small><strong>{post.title}</strong></span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** The author card a new writer is about to create, filled in live from the form. */
function Byline({ draft }: { draft: BylineDraft }) {
  const { t } = useI18n()
  const name = draft.name.trim() || t('auth.preview_name')
  const handle = draft.handle.trim() || t('auth.preview_handle')
  return (
    <div className="byline lg lg-strong" style={{ '--hue': hue_of(handle) } as CSSProperties}>
      <div className="byline-head">
        <span className="byline-avatar">{name.charAt(0).toUpperCase()}</span>
        <span><strong>{name}</strong><small>@{handle}</small></span>
      </div>
      <p>{t('auth.preview_post')}</p>
      <span className="byline-lines"><i /><i /><i /></span>
      <span className="chip">{t('auth.preview_now')}</span>
    </div>
  )
}

const STAMPS: Record<'mail' | 'key', IconName> = { mail: 'mail', key: 'key' }

export function AuthScene({ kind, draft }: { kind: SceneKind; draft: BylineDraft }) {
  const { t } = useI18n()
  const words = [t(`auth.scene_${kind}_a`), t(`auth.scene_${kind}_b`)].filter(Boolean)
  const ink = t(`auth.scene_${kind}_ink`)
  return (
    <aside className="auth-scene">
      {/* Keyed so the headline condenses out of a blur again when the page or language changes. */}
      <p className="scene-title" key={`${kind}-${ink}`}>
        {words.map((word, index) => <span key={word} className="word" style={{ '--i': index } as CSSProperties}>{word} </span>)}
        <span className="word app-ink" style={{ '--i': words.length } as CSSProperties}>{ink}</span>
      </p>
      <p className="scene-sub muted">{t(`auth.scene_${kind}_sub`)}</p>
      {kind === 'login' && <Notes />}
      {kind === 'register' && <Byline draft={draft} />}
      {(kind === 'mail' || kind === 'key') && <span className="stamp lg lg-strong" aria-hidden="true"><Icon name={STAMPS[kind]} size={64} strokeWidth={1.4} /></span>}
    </aside>
  )
}
