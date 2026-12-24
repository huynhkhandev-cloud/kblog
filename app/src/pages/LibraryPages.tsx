import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ErrorNotice } from '../components/State'
import { useSession } from '../hooks/useSession'
import { api, ApiError } from '../lib/api.client'

export function AccountPage() {
  const { profile, refresh } = useSession()
  const navigate = useNavigate()
  const [accepted, set_accepted] = useState(false)
  const [busy, set_busy] = useState(false)
  const [error, set_error] = useState<ApiError>()
  if (!profile) return null
  const enroll = async () => {
    set_busy(true)
    set_error(undefined)
    try {
      await api.post('/me/author', { terms_version: 'v1' })
      await refresh()
      navigate('/studio')
    } catch (failure) {
      set_error(failure instanceof ApiError ? failure : undefined)
    } finally {
      set_busy(false)
    }
  }
  return (
    <div className="stack">
      <h1>Account</h1>
      <section className="panel lg">
        <dl className="stack" style={{ margin: 0 }}>
          <div><dt className="muted">Display name</dt><dd style={{ margin: 0 }}>{profile.display_name}</dd></div>
          <div><dt className="muted">Handle</dt><dd style={{ margin: 0 }}><Link to={`/authors/${profile.handle}`}>@{profile.handle}</Link></dd></div>
          <div><dt className="muted">Email</dt><dd style={{ margin: 0 }}>{profile.email}</dd></div>
          <div><dt className="muted">Role</dt><dd style={{ margin: 0, textTransform: 'capitalize' }}>{profile.role}</dd></div>
        </dl>
      </section>
      {profile.can_enroll && (
        <section className="panel lg stack">
          <h2>Become an author</h2>
          <p className="muted">Authors can write, publish and manage their own articles. Terms v1: you own your writing, you will not post spam or illegal content, and staff may hide posts that break these rules.</p>
          <label className="row"><input type="checkbox" checked={accepted} onChange={(event) => set_accepted(event.target.checked)} /> I accept the author terms (v1)</label>
          {error && <ErrorNotice error={error} />}
          <div><button type="button" className="btn btn-primary" disabled={!accepted || busy} onClick={() => void enroll()}>{busy ? 'Enrolling…' : 'Become an author'}</button></div>
        </section>
      )}
    </div>
  )
}
