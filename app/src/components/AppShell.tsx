import { Link, NavLink, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router'
import { useLayoutEffect } from 'react'
import { can_write, useSession } from '../hooks/useSession'
import { useSlider } from '../hooks/useSlider'
import { useTheme } from '../hooks/useTheme'
import { LANGUAGES, useI18n } from '../lib/i18n'
import { smooth } from '../lib/transition'
import { Icon } from './Icon'
import { Switcher } from './Switcher'
import { Wallpaper } from './Wallpaper'

const AUTH_SECTIONS = new Set(['login', 'register', 'verify', 'forgot', 'reset'])

export function AppShell() {
  const { profile, sign_out } = useSession()
  const { theme, set_theme } = useTheme()
  const { t, language, set_language } = useI18n()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const nav = useSlider<HTMLElement>('a[aria-current="page"]', [pathname, language, profile])
  // Keyed by section, not by full path: saving a new post moves studio/new to studio/:id and must not remount the editor.
  const first = pathname.split('/')[1] ?? ''
  // The auth pages share one panel, which must stay mounted so its tabs can slide.
  const section = AUTH_SECTIONS.has(first) ? 'auth' : first
  // A new page starts at its top; Back and Forward keep what the browser restores.
  const navigation = useNavigationType()
  useLayoutEffect(() => {
    if (navigation === 'PUSH') window.scrollTo(0, 0)
  }, [pathname, navigation])

  return (
    <div className="glass-scope shell">
      <Wallpaper />
      <a className="sr-only skip-link" href="#main">{t('nav.skip')}</a>
      <header className="menubar">
        <div className="island lg lg-strong">
        <Link className="brand" to="/" aria-label={t('nav.home')}>
          <span className="brand-mark">
            {/* How far down the page you are; the scrollbar is not the place to look. */}
            <svg viewBox="0 0 36 36" aria-hidden="true"><circle className="progress-ring" cx="18" cy="18" r="16.5" pathLength="1" /></svg>
            <b>k</b>
          </span>
          <span className="brand-name">kbo<b>g</b></span>
        </Link>

        </div>
        <div className="island island-nav lg lg-strong">
        <nav ref={nav.track} className="nav" aria-label={t('nav.main')} style={nav.style} data-ready={nav.ready ? '' : undefined}>
          <span className="nav-thumb" aria-hidden="true" />
          <NavLink to="/" end><Icon name="clock" /><span>{t('nav.latest')}</span></NavLink>
          <NavLink to="/search"><Icon name="search" /><span>{t('nav.search')}</span></NavLink>
          {profile && <NavLink to="/following"><Icon name="heart" /><span>{t('nav.following')}</span></NavLink>}
          {profile && <NavLink to="/saved"><Icon name="bookmark" /><span>{t('nav.saved')}</span></NavLink>}
          {can_write(profile) && <NavLink to="/studio"><Icon name="pen" /><span>{t('nav.my_posts')}</span></NavLink>}
        </nav>

        </div>
        <div className="island lg lg-strong">
          <Switcher label={t('language.label')} value={language} on_change={(next) => smooth(() => set_language(next))} options={LANGUAGES.map((item) => ({ value: item.code, label: item.name, content: <span className="switcher-text">{item.short}</span> }))} />
          <Switcher label={t('theme.label')} value={theme} on_change={(next) => smooth(() => set_theme(next))} options={[
            { value: 'light', label: t('theme.to_light'), content: <Icon name="sun" size={17} /> },
            { value: 'dark', label: t('theme.to_dark'), content: <Icon name="moon" size={17} /> },
          ]} />
          {profile ? (
            <>
              <Link className="tool" to="/account" title={t('action.account')}><Icon name="user" /><span className="tool-name">{profile.display_name}</span></Link>
              <button type="button" className="tool tool-round" onClick={() => void sign_out().then(() => navigate('/'))} aria-label={t('action.sign_out')} title={t('action.sign_out')}><Icon name="logout" /></button>
            </>
          ) : (
            <Link className="btn btn-primary btn-small" to="/login"><Icon name="login" size={16} /><span>{t('action.sign_in')}</span></Link>
          )}
        </div>
      </header>
      <main id="main" tabIndex={-1} className="shell-main"><div key={section} className="page"><Outlet /></div></main>
      <footer className="shell-footer muted">{t('footer.tagline')}</footer>
    </div>
  )
}
