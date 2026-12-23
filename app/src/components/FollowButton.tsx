import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useSession } from '../hooks/useSession'
import { api, ApiError } from '../lib/api.client'

/** Follow or unfollow a writer or tag. Visitors are sent to sign in and return to this page. */
export function FollowButton({ kind, target_id }: { kind: 'author' | 'tag'; target_id: string }) {
  const { profile } = useSession()
  const location = useLocation()
  const [following, set_following] = useState<boolean>()
  const [busy, set_busy] = useState(false)
  const [error, set_error] = useState<ApiError>()

  useEffect(() => {
    if (!profile) return
    const controller = new AbortController()
    api.get<{ following: boolean }>(`/me/follows/${kind}/${target_id}`, undefined, controller.signal).then(
      (state) => set_following(state.following),
      () => undefined,
    )
    return () => controller.abort()
  }, [profile, kind, target_id])

  if (!profile) return <Link className="btn btn-ghost" to={`/login?next=${encodeURIComponent(location.pathname)}`}>Sign in to follow</Link>

  const toggle = async () => {
    set_busy(true)
    set_error(undefined)
    try {
      if (following) await api.delete(`/me/follows/${kind}/${target_id}`)
      else await api.post(`/me/follows/${kind}/${target_id}`)
      set_following(!following)
    } catch (failure) {
      set_error(failure instanceof ApiError ? failure : undefined)
    } finally {
      set_busy(false)
    }
  }

  return (
    <div className="stack">
      <button type="button" className={following ? 'btn btn-ghost' : 'btn btn-primary'} onClick={() => void toggle()} disabled={busy || following === undefined} aria-pressed={following}>
        {following ? 'Following' : 'Follow'}
      </button>
      {error && <span className="field-error" role="alert">{error.code === 'follow_limit' ? <>You follow the maximum of 500. <Link to="/following/manage">Manage follows</Link></> : error.message}</span>}
    </div>
  )
}
