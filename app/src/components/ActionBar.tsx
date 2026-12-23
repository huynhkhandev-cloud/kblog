import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useSession } from '../hooks/useSession'
import { api, ApiError, post_with_status } from '../lib/api.client'
import type { ViewerState } from '../lib/api.types'

interface ActionBarProps {
  post_id: string
  like_count: number
  title: string
}

export function ActionBar({ post_id, like_count, title }: ActionBarProps) {
  const { profile } = useSession()
  const location = useLocation()
  const [state, set_state] = useState<ViewerState>()
  const [likes, set_likes] = useState(like_count)
  const [message, set_message] = useState('')
  const [busy, set_busy] = useState<'like' | 'bookmark'>()
  const dialog = useRef<HTMLDialogElement>(null)
  const [reason, set_reason] = useState('spam')
  const [detail, set_detail] = useState('')

  useEffect(() => {
    if (!profile) return
    const controller = new AbortController()
    api.get<ViewerState>(`/me/posts/${post_id}/state`, undefined, controller.signal).then(set_state, () => undefined)
    return () => controller.abort()
  }, [profile, post_id])

  if (!profile) {
    return (
      <p className="row">
        <Link className="btn btn-ghost btn-small" to={`/login?next=${encodeURIComponent(location.pathname)}`}>Sign in to like, save, follow or comment</Link>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => void navigator.clipboard.writeText(window.location.href)}>Copy link</button>
      </p>
    )
  }

  const toggle = async (kind: 'like' | 'bookmark') => {
    if (!state || busy) return
    const on = kind === 'like' ? state.liked : state.bookmarked
    set_busy(kind)
    try {
      if (on) await api.delete(`/me/posts/${post_id}/${kind}`)
      else await api.post(`/me/posts/${post_id}/${kind}`)
      set_state({ ...state, [kind === 'like' ? 'liked' : 'bookmarked']: !on })
      if (kind === 'like') set_likes((count) => Math.max(0, count + (on ? -1 : 1)))
    } catch (error) {
      set_message(error instanceof ApiError ? error.message : 'Could not save that.')
    } finally {
      set_busy(undefined)
    }
  }

  const report = async () => {
    try {
      const { status } = await post_with_status('/me/reports', { target_type: 'post', target_id: post_id, reason, ...(detail.trim() && { detail: detail.trim() }) })
      set_message(status === 201 ? 'Report submitted. Thank you.' : 'Already reported. Our team is reviewing it.')
      dialog.current?.close()
    } catch (error) {
      set_message(error instanceof ApiError ? error.message : 'Could not send the report.')
    }
  }

  return (
    <div className="stack">
      <div className="row">
        <button type="button" className={state?.liked ? 'btn btn-primary btn-small' : 'btn btn-ghost btn-small'} aria-pressed={state?.liked ?? false} disabled={!state || busy !== undefined} onClick={() => void toggle('like')}>♥ {likes}</button>
        <button type="button" className={state?.bookmarked ? 'btn btn-primary btn-small' : 'btn btn-ghost btn-small'} aria-pressed={state?.bookmarked ?? false} disabled={!state || busy !== undefined} onClick={() => void toggle('bookmark')}>{state?.bookmarked ? 'Saved' : 'Save'}</button>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => void navigator.clipboard.writeText(window.location.href)}>Copy link</button>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => dialog.current?.showModal()}>Report</button>
      </div>
      <p className="hint" role="status" aria-live="polite">{message}</p>
      <dialog ref={dialog} aria-labelledby="report-title">
        <form method="dialog" className="stack" onSubmit={(event) => { event.preventDefault(); void report() }}>
          <h3 id="report-title">Report “{title}”</h3>
          <div className="field">
            <label htmlFor="report-reason">Reason</label>
            <select id="report-reason" value={reason} onChange={(event) => set_reason(event.target.value)}>
              <option value="spam">Spam</option><option value="abuse">Abuse</option><option value="copyright">Copyright</option><option value="other">Other</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="report-detail">Details (optional)</label>
            <textarea id="report-detail" style={{ minHeight: 90 }} maxLength={500} value={detail} onChange={(event) => set_detail(event.target.value)} />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary">Send report</button>
            <button type="button" className="btn btn-ghost" onClick={() => dialog.current?.close()}>Cancel</button>
          </div>
        </form>
      </dialog>
    </div>
  )
}
