import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router'
import { useEffect, useRef } from 'react'
import { cap, useI18n } from '../hooks/useI18n'
import { is_staff, useSession } from '../hooks/useSession'
import { useTheme } from '../hooks/useTheme'
import { Icon, type IconName } from './Icon'
import { LangSwitch } from './LangSwitch'
import { Skeletons } from './State'
import { Wallpaper } from './Wallpaper'

const MAIN: readonly (readonly [string, IconName, string])[] = [
  ['/dashboard', 'home', 'Dashboard'], ['/activity', 'chart', 'Activity'], ['/posts', 'posts', 'Posts'], ['/comments', 'comment', 'Comments'], ['/reports', 'flag', 'Reports'],
]
const ADMIN: typeof MAIN = [
  ['/users', 'users', 'Users'], ['/taxonomy/categories', 'folder', 'Categories'], ['/taxonomy/tags', 'tag', 'Tags'], ['/settings', 'gear', 'Settings'], ['/audit', 'clock', 'Audit'],
]
export function Shell() {
  const { profile, loading, sign_out } = useSession()
  const { theme, toggle } = useTheme()
  const { t } = useI18n()
  const location = useLocation()
  const main = useRef<HTMLElement>(null)
  // The page itself never scrolls, so a new route has to reset the pane that does.
  useEffect(() => { main.current?.scrollTo(0, 0) }, [location.pathname])
  if (loading) return <div className="glass-scope shell"><Wallpaper /><main className="shell-main"><Skeletons count={1} /></main></div>
  if (!profile) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />
  if (!is_staff(profile)) {
    return (
      <div className="glass-scope shell"><Wallpaper />
        <main className="shell-main"><section className="panel lg lg-strong" style={{ maxWidth: 520, margin: '0 auto' }}>
          <h1>{t('No access')}</h1><p className="muted">{t('This console is for editors and admins. You are signed in as {name}.', { name: profile.display_name })}</p>
          <button type="button" className="btn btn-ghost" onClick={() => void sign_out()}>{t('Sign out')}</button>
        </section></main>
      </div>
    )
  }
  const admin = profile.role === 'admin'
  const current = [...MAIN, ...ADMIN].find(([to]) => location.pathname.startsWith(to))
  const link = ([to, icon, label]: (typeof MAIN)[number]) => <NavLink key={to} to={to}><Icon name={icon} />{t(label)}</NavLink>
  return (
    <div className="glass-scope app">
      <Wallpaper />
      <a className="sr-only skip-link" href="#main">{t('Skip to content')}</a>
      <header className="appbar">
        <Link className="brand" to="/">kbog <b>console</b></Link>
        <p className="appbar-title">{current && t(current[2])}</p>
        <LangSwitch />
        <button type="button" className="icon-btn" onClick={toggle} aria-label={t(theme === 'dark' ? 'Use light theme' : 'Use dark theme')} title={t(theme === 'dark' ? 'Use light theme' : 'Use dark theme')}><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>
        <div className="account">
          <span className="account-face" aria-hidden="true">{profile.display_name.charAt(0).toUpperCase()}</span>
          <span className="account-name">{profile.display_name}<small>{cap(t(profile.role))}</small></span>
        </div>
        <button type="button" className="icon-btn" onClick={() => void sign_out()} aria-label={t('Sign out')} title={t('Sign out')}><Icon name="logout" /></button>
      </header>
      <nav className="drawer" aria-label={t('Console navigation')}>
        {MAIN.map(link)}
        {admin && <><p>{t('Administration')}</p>{ADMIN.map(link)}</>}
      </nav>
      <main id="main" ref={main} tabIndex={-1} className="app-main"><div><Outlet /></div></main>
    </div>
  )
}

/** Hidden routes are also refused by the API; this only keeps editors from landing on a dead page. */
export function AdminOnly() {
  const { profile } = useSession()
  return profile?.role === 'admin' ? <Outlet /> : <Navigate to="/dashboard" replace />
}
