import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import { can_write, useSession } from '../hooks/useSession'
import { useTheme } from '../hooks/useTheme'
import { usePointerParallax } from '../hooks/usePointerParallax'
import { Wallpaper } from './Wallpaper'

export function AppShell() {
  const { profile, sign_out } = useSession()
  const { theme, toggle } = useTheme()
  const navigate = useNavigate()
  usePointerParallax()

  return (
    <div className="glass-scope shell">
      <Wallpaper />
      <a className="sr-only skip-link" href="#main">Skip to content</a>
      <header className="shell-header lg">
        <Link className="brand" to="/">kbo<b>g</b></Link>
        <nav className="nav" aria-label="Main navigation">
          <NavLink to="/" end>Latest</NavLink>
          <NavLink to="/search">Search</NavLink>
          {profile && <NavLink to="/following">Following</NavLink>}
          {profile && <NavLink to="/saved">Saved</NavLink>}
          {can_write(profile) && <NavLink to="/studio">My posts</NavLink>}
        </nav>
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
      </header>
      <main id="main" tabIndex={-1} className="shell-main"><Outlet /></main>
      <footer className="shell-footer muted">kbog ✦ write it, publish it, argue about it.</footer>
    </div>
  )
}
