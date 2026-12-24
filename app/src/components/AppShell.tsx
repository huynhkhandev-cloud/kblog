import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import { can_write, useSession } from '../hooks/useSession'
import { useTheme } from '../hooks/useTheme'
import { Wallpaper } from './Wallpaper'

export function AppShell() {
  const { profile, sign_out } = useSession()
  const { theme, toggle } = useTheme()
  const navigate = useNavigate()

  return (
    <div className="glass-scope shell">
      <Wallpaper />
      <a className="sr-only skip-link" href="#main">Skip to content</a>
      <header className="menubar">
        <div className="island lg lg-strong">
          <Link className="brand" to="/" aria-label="kbog home">
            <span className="brand-mark">
              {/* How far down the page you are; the scrollbar is not the place to look. */}
              <svg viewBox="0 0 36 36" aria-hidden="true"><circle className="progress-ring" cx="18" cy="18" r="16.5" pathLength="1" /></svg>
              <b>k</b>
            </span>
            <span className="brand-name">kbo<b>g</b></span>
          </Link>
        </div>
        <div className="island island-nav lg lg-strong">
          <nav className="nav" aria-label="Main navigation">
            <NavLink to="/" end>Latest</NavLink>
            <NavLink to="/search">Search</NavLink>
            {profile && <NavLink to="/following">Following</NavLink>}
            {profile && <NavLink to="/saved">Saved</NavLink>}
            {can_write(profile) && <NavLink to="/studio">My posts</NavLink>}
          </nav>
        </div>
        <div className="island lg lg-strong">
          <button type="button" className="btn btn-ghost btn-small" onClick={toggle} aria-pressed={theme === 'dark'}>
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
          {profile ? (
            <>
              <Link className="btn btn-ghost btn-small" to="/account">{profile.display_name}</Link>
              <button type="button" className="btn btn-ghost btn-small" onClick={() => void sign_out().then(() => navigate('/'))}>Sign out</button>
            </>
          ) : (
            <Link className="btn btn-primary btn-small" to="/login">Sign in</Link>
          )}
        </div>
      </header>
      <main id="main" tabIndex={-1} className="shell-main"><Outlet /></main>
      <footer className="shell-footer muted">kbog — write, publish, moderate.</footer>
    </div>
  )
}
