import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router'
import { useEffect, useRef, useState } from 'react'
import { cap, useI18n } from '../hooks/useI18n'
import { is_staff, useSession } from '../hooks/useSession'
import { Icon, type IconName } from './Icon'
import { JumpSearch } from './JumpSearch'
import { KatiChat } from './KatiChat'
import { LangSwitch } from './LangSwitch'
import { ThemeSwitch } from './ThemeSwitch'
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
  const { t, locale } = useI18n()
  const [menu, set_menu] = useState(false)
  const popover = useRef<HTMLDivElement>(null)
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
  const pages = admin ? [...MAIN, ...ADMIN] : MAIN
  const current = pages.find(([to]) => location.pathname.startsWith(to))
  const link = ([to, icon, label]: (typeof MAIN)[number]) => <NavLink key={to} to={to} onClick={() => set_menu(false)}><Icon name={icon} />{t(label)}</NavLink>
  const initial = profile.display_name.charAt(0).toUpperCase()
  return (
    <div className="glass-scope app">
      <Wallpaper />
      <a className="sr-only skip-link" href="#main">{t('Skip to content')}</a>
      <nav className="side app-glass" data-open={menu ? '' : undefined} aria-label={t('Console navigation')}>
        <Link className="brand" to="/">kbog <b>console</b></Link>
        {MAIN.map(link)}
        {admin && <><p>{t('Administration')}</p>{ADMIN.map(link)}</>}
      </nav>
      {menu && <button type="button" className="side-scrim" aria-label={t('Close menu')} onClick={() => set_menu(false)} />}
      <header className="appbar app-glass">
        <button type="button" className="round-btn menu-btn" aria-label={t('Open menu')} aria-expanded={menu} onClick={() => set_menu(true)}><Icon name="menu" /></button>
        <div className="appbar-page">
          <span className="appbar-tile" aria-hidden="true"><Icon name={current?.[1] ?? 'home'} /></span>
          <p><strong>{current && t(current[2])}</strong><small>{new Date().toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}</small></p>
        </div>
        <JumpSearch pages={pages} />
        <LangSwitch />
        <ThemeSwitch />
        <span className="appbar-rule" aria-hidden="true" />
        <button type="button" className="account-btn" popoverTarget="account-menu" aria-label={profile.display_name}>
          <span className="account-face" aria-hidden="true">{initial}</span>
          <span>{profile.display_name}</span>
          <Icon name="arrow" size={14} />
        </button>
        <div id="account-menu" ref={popover} popover="auto" className="account-menu">
          <p>{profile.display_name}<small>{cap(t(profile.role))}</small></p>
          {admin && <Link to="/settings" onClick={() => popover.current?.hidePopover()}><Icon name="gear" size={17} />{t('Settings')}</Link>}
          <Link to="/"><Icon name="home" size={17} />{t('Home')}</Link>
          <button type="button" onClick={() => void sign_out()}><Icon name="logout" size={17} />{t('Sign out')}</button>
        </div>
      </header>
      <main id="main" ref={main} tabIndex={-1} className="app-main"><div><Outlet /></div></main>
      <KatiChat person={profile.display_name.split(' ').at(-1) ?? ''} />
    </div>
  )
}

/** Hidden routes are also refused by the API; this only keeps editors from landing on a dead page. */
export function AdminOnly() {
  const { profile } = useSession()
  return profile?.role === 'admin' ? <Outlet /> : <Navigate to="/dashboard" replace />
}
