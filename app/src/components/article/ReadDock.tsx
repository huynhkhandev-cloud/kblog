import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useSession } from '../../hooks/useSession'
import { api, ApiError } from '../../lib/api.client'
import type { ViewerState } from '../../lib/api.types'
import { useI18n } from '../../lib/i18n'
import { Icon, type IconName } from '../Icon'
import { ReportDialog } from './ReportDialog'
import { ShareDialog } from './ShareDialog'

interface ReadDockProps {
  post_id: string
  like_count: number
  comment_count: number
  title: string
}

const NOTE_MS = 3000

interface DockButtonProps {
  icon: IconName
  label: string
  onClick: () => void
  pressed?: boolean
  count?: number
}

function DockButton({ icon, label, onClick, pressed, count }: DockButtonProps) {
  return (
    <button type="button" className="dock-button" aria-label={count === undefined ? label : `${label}: ${count}`} data-tip={label} aria-pressed={pressed} onClick={onClick}>
      <Icon name={icon} />
      {count !== undefined && <small aria-hidden="true">{count}</small>}
    </button>
  )
}

/** The reader's tools, floating beside the story on wide screens and along the bottom on phones. */
export function ReadDock({ post_id, like_count, comment_count, title }: ReadDockProps) {
  const { t } = useI18n()
  const { profile } = useSession()
  const location = useLocation()
  const navigate = useNavigate()
  const [state, set_state] = useState<ViewerState>()
  const [likes, set_likes] = useState(like_count)
  const [note, set_note] = useState('')
  const [busy, set_busy] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const share_dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (!profile) return
    const controller = new AbortController()
    api.get<ViewerState>(`/me/posts/${post_id}/state`, undefined, controller.signal).then(set_state, () => undefined)
    return () => controller.abort()
  }, [profile, post_id])

  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => set_note(''), NOTE_MS)
    return () => clearTimeout(timer)
  }, [note])

  const sign_in = () => navigate(`/login?next=${encodeURIComponent(location.pathname)}`)

  const toggle = async (kind: 'like' | 'bookmark') => {
    if (!profile) return sign_in()
    if (!state || busy) return
    const key = kind === 'like' ? 'liked' : 'bookmarked'
    const on = state[key]
    set_busy(true)
    try {
      if (on) await api.delete(`/me/posts/${post_id}/${kind}`)
      else await api.post(`/me/posts/${post_id}/${kind}`)
      set_state({ ...state, [key]: !on })
      if (kind === 'like') set_likes((count) => Math.max(0, count + (on ? -1 : 1)))
    } catch (error) {
      set_note(error instanceof ApiError ? error.message : t('dock.failed'))
    } finally {
      set_busy(false)
    }
  }

  const copy = () => navigator.clipboard.writeText(window.location.href).then(() => set_note(t('dock.copied')), () => set_note(t('dock.failed')))

  return (
    <div className="read-dock">
      <div className="dock-bar lg lg-strong" role="toolbar" aria-label={t('dock.label')}>
        <DockButton icon="heart" label={t('dock.like')} count={likes} pressed={state?.liked ?? false} onClick={() => void toggle('like')} />
        <DockButton icon="comment" label={t('comments.title')} count={comment_count} onClick={() => document.getElementById('comments')?.scrollIntoView({ behavior: 'smooth' })} />
        <DockButton icon="bookmark" label={t(state?.bookmarked ? 'dock.saved' : 'dock.save')} pressed={state?.bookmarked ?? false} onClick={() => void toggle('bookmark')} />
        <DockButton icon="share" label={t('share.button')} onClick={() => (profile ? share_dialog.current?.showModal() : sign_in())} />
        <DockButton icon="link" label={t('dock.copy')} onClick={() => void copy()} />
        <DockButton icon="flag" label={t('dock.report')} onClick={() => (profile ? dialog.current?.showModal() : sign_in())} />
      </div>
      <p className="dock-note" role="status" aria-live="polite">{note}</p>
      <ShareDialog ref={share_dialog} post_id={post_id} title={title} on_done={set_note} />
      <ReportDialog ref={dialog} post_id={post_id} title={title} on_done={set_note} />
    </div>
  )
}
