import { NavLink, Navigate, Outlet, useLocation } from 'react-router'
import { is_staff, useSession } from '../hooks/useSession'
import { useTheme } from '../hooks/useTheme'
import { Skeletons } from './State'
import { Wallpaper } from './Wallpaper'

export function Shell() {
  const { profile, loading, sign_out } = useSession()
  const { theme, toggle } = useTheme()
  const location = useLocation()
  if (loading) return <div className="glass-scope shell"><Wallpaper /><main className="shell-main"><Skeletons count={1} /></main></div>
  if (!profile) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />
  if (!is_staff(profile)) {
    return (
      <div className="glass-scope shell"><Wallpaper />
        <main className="shell-main"><section className="panel lg lg-strong" style={{ maxWidth: 520, margin: '0 auto' }}>
          <h1>No access</h1><p className="muted">This console is for editors and admins. You are signed in as {profile.display_name}.</p>
          <button type="button" className="btn btn-ghost" onClick={() => void sign_out()}>Sign out</button>
        </section></main>
      </div>
    )
  }
  const admin = profile.role === 'admin'
  return (
    <div className="glass-scope shell">
      <Wallpaper />
      <a className="sr-only skip-link" href="#main">Skip to content</a>
      <header className="shell-header lg">
        <span className="brand">kbog <b>console</b></span>
        <nav className="nav" aria-label="Console navigation">
          <NavLink to="/" end>Activity</NavLink>
          <NavLink to="/posts">Posts</NavLink>
          <NavLink to="/comments">Comments</NavLink>
          <NavLink to="/reports">Reports</NavLink>
          {admin && <NavLink to="/users">Users</NavLink>}
          {admin && <NavLink to="/taxonomy/categories">Categories</NavLink>}
          {admin && <NavLink to="/taxonomy/tags">Tags</NavLink>}
          {admin && <NavLink to="/settings">Settings</NavLink>}
          {admin && <NavLink to="/audit">Audit</NavLink>}
        </nav>
        <button type="button" className="btn btn-ghost btn-small" onClick={toggle} aria-pressed={theme === 'dark'}>{theme === 'dark' ? 'Light' : 'Dark'}</button>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => void sign_out()}>Sign out</button>
      </header>
      <main id="main" tabIndex={-1} className="shell-main"><Outlet /></main>
    </div>
  )
}

/** Hidden routes are also refused by the API; this only keeps editors from landing on a dead page. */
export function AdminOnly() {
  const { profile } = useSession()
  return profile?.role === 'admin' ? <Outlet /> : <Navigate to="/" replace />
}
