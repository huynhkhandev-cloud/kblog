import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import { can_write, useSession } from '../hooks/useSession'
import { useTheme } from '../hooks/useTheme'
import { LANGUAGES, useI18n } from '../lib/i18n'
import { Icon } from './Icon'
import { Wallpaper } from './Wallpaper'

export function AppShell() {
  const { profile, sign_out } = useSession()
  const { theme, toggle } = useTheme()
  const { t, language, set_language } = useI18n()
  const navigate = useNavigate()
  const next_language = LANGUAGES.find((item) => item.code !== language) ?? LANGUAGES[0]!
  const current_language = LANGUAGES.find((item) => item.code === language) ?? LANGUAGES[0]!

  return (
    <div className="glass-scope shell">
      <Wallpaper />
      <a className="sr-only skip-link" href="#main">{t('nav.skip')}</a>
      <header className="topbar">
        {/* The glass is its own layer: backdrop-filter on the header would trap the fixed mobile dock inside it. */}
        <span className="topbar-glass lg lg-strong" aria-hidden="true" />
        <Link className="brand" to="/" aria-label={t('nav.home')}>
          <span className="brand-mark">
            {/* How far down the page you are; the scrollbar is not the place to look. */}
            <svg viewBox="0 0 36 36" aria-hidden="true"><circle className="progress-ring" cx="18" cy="18" r="16.5" pathLength="1" /></svg>
            <b>k</b>
          </span>
          <span className="brand-name">kbo<b>g</b></span>
        </Link>

        <nav className="nav" aria-label={t('nav.main')}>
          <NavLink to="/" end><Icon name="clock" /><span>{t('nav.latest')}</span></NavLink>
          <NavLink to="/search"><Icon name="search" /><span>{t('nav.search')}</span></NavLink>
          {profile && <NavLink to="/following"><Icon name="heart" /><span>{t('nav.following')}</span></NavLink>}
          {profile && <NavLink to="/saved"><Icon name="bookmark" /><span>{t('nav.saved')}</span></NavLink>}
          {can_write(profile) && <NavLink to="/studio"><Icon name="pen" /><span>{t('nav.my_posts')}</span></NavLink>}
        </nav>

        <div className="tools">
          <button type="button" className="tool" onClick={() => set_language(next_language.code)} aria-label={`${t('language.label')}: ${current_language.name}. → ${next_language.name}`} title={next_language.name}>
            <Icon name="languages" /><span className="tool-code">{current_language.short}</span>
          </button>
          <button type="button" className="tool tool-round" onClick={toggle} aria-pressed={theme === 'dark'} aria-label={theme === 'dark' ? t('theme.to_light') : t('theme.to_dark')} title={theme === 'dark' ? t('theme.to_light') : t('theme.to_dark')}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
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
      <main id="main" tabIndex={-1} className="shell-main"><Outlet /></main>
      <footer className="shell-footer muted">{t('footer.tagline')}</footer>
    </div>
  )
}
