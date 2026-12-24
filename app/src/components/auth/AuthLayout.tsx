import { useState } from 'react'
import { NavLink, Outlet, useLocation, useOutletContext } from 'react-router'
import { useSlider } from '../../hooks/useSlider'
import { useI18n } from '../../lib/i18n'
import type { MessageKey } from '../../lib/messages'
import { Icon, type IconName } from '../Icon'
import { AuthScene, type BylineDraft } from './AuthScene'
import './auth.css'

export interface AuthOutlet {
  set_draft: (draft: BylineDraft) => void
}
export const useAuthOutlet = () => useOutletContext<AuthOutlet>()

const PANELS: Record<string, { title: MessageKey; icon: IconName; scene: 'login' | 'register' | 'mail' | 'key' }> = {
  login: { title: 'auth.login_title', icon: 'lock', scene: 'login' },
  register: { title: 'auth.register_title', icon: 'pen', scene: 'register' },
  verify: { title: 'auth.verify_title', icon: 'mail', scene: 'mail' },
  forgot: { title: 'auth.forgot_title', icon: 'key', scene: 'key' },
  reset: { title: 'auth.reset_title', icon: 'key', scene: 'key' },
}

/** One desk for every auth page: the story on the left, the glass window with the form on the right. */
export function AuthLayout() {
  const { t } = useI18n()
  const { pathname } = useLocation()
  const page = pathname.split('/')[1] ?? 'login'
  const panel = PANELS[page] ?? PANELS.login!
  const tabbed = page === 'login' || page === 'register'
  const [draft, set_draft] = useState<BylineDraft>({ name: '', handle: '' })
  const tabs = useSlider<HTMLElement>('a[aria-current="page"]', [pathname, t])
  const initial = panel.scene === 'register' ? draft.name.trim().charAt(0).toUpperCase() : ''

  return (
    <div className="auth-desk">
      <AuthScene kind={panel.scene} draft={draft} />
      <section className="auth-panel lg lg-strong" aria-labelledby="auth-title">
        {/* The traffic lights of a window: decoration only. */}
        <span className="lights" aria-hidden="true"><i /><i /><i /></span>
        <div className="auth-avatar" aria-hidden="true">{initial ? <b>{initial}</b> : <Icon key={panel.icon} name={panel.icon} size={28} />}</div>
        {tabbed && (
          <nav ref={tabs.track} className="auth-tabs lg-track" aria-label={t('auth.tabs')} style={tabs.style} data-ready={tabs.ready ? '' : undefined}>
            <span className="auth-tabs-thumb lg-thumb" aria-hidden="true" />
            <NavLink to="/login" replace>{t('auth.tab_login')}</NavLink>
            <NavLink to="/register" replace>{t('auth.tab_register')}</NavLink>
          </nav>
        )}
        <h1 id="auth-title" className={tabbed ? 'sr-only' : 'auth-title'}>{t(panel.title)}</h1>
        <div key={page} className="auth-body"><Outlet context={{ set_draft } satisfies AuthOutlet} /></div>
      </section>
    </div>
  )
}
