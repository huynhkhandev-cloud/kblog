import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router'
import { is_staff, useSession } from '../hooks/useSession'
import { useTheme } from '../hooks/useTheme'
import { Icon, type IconName } from './Icon'
import { Skeletons } from './State'
import { Wallpaper } from './Wallpaper'

const MAIN: readonly (readonly [string, IconName, string])[] = [
  ['/dashboard', 'home', 'Dashboard'], ['/activity', 'chart', 'Activity'], ['/posts', 'posts', 'Posts'], ['/comments', 'comment', 'Comments'], ['/reports', 'flag', 'Reports'],
]
const ADMIN: typeof MAIN = [
  ['/users', 'users', 'Users'], ['/taxonomy/categories', 'folder', 'Categories'], ['/taxonomy/tags', 'tag', 'Tags'], ['/settings', 'gear', 'Settings'], ['/audit', 'clock', 'Audit'],
]
const link = ([to, icon, label]: (typeof MAIN)[number]) => <NavLink key={to} to={to}><Icon name={icon} />{label}</NavLink>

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
      <header className="topbar">
        <Link className="brand lg lg-strong" to="/">kbog <b>console</b></Link>
        <div className="account lg lg-strong">
          <span className="account-face" aria-hidden="true">{profile.display_name.charAt(0).toUpperCase()}</span>
          <span className="account-name">{profile.display_name}<small>{profile.role}</small></span>
          <button type="button" className="round" onClick={toggle} aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'} title={theme === 'dark' ? 'Light' : 'Dark'}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} /></button>
          <button type="button" className="round" onClick={() => void sign_out()} aria-label="Sign out" title="Sign out"><Icon name="logout" size={18} /></button>
        </div>
      </header>
      <aside className="side lg lg-strong">
        <nav aria-label="Console navigation">
          {MAIN.map(link)}
          {admin && <><p>Administration</p>{ADMIN.map(link)}</>}
        </nav>
      </aside>
      <main id="main" tabIndex={-1} className="shell-main"><Outlet /></main>
    </div>
  )
}

/** Hidden routes are also refused by the API; this only keeps editors from landing on a dead page. */
export function AdminOnly() {
  const { profile } = useSession()
  return profile?.role === 'admin' ? <Outlet /> : <Navigate to="/dashboard" replace />
}
