import { useId, useRef } from 'react'
import { Link, useNavigate } from 'react-router'
import { can_write } from '../hooks/useSession'
import type { Profile } from '../lib/api.types'
import { useI18n } from '../lib/i18n'
import type { MessageKey } from '../lib/messages'
import { Icon, type IconName } from './Icon'
import { spoken_name } from '../lib/names'

interface Item { to: string; icon: IconName; label: MessageKey }

const items_for = (profile: Profile): Item[] => [
  ...(can_write(profile)
    ? ([{ to: '/studio/new', icon: 'plus', label: 'menu.write' }, { to: '/studio', icon: 'pen', label: 'nav.my_posts' }] as const)
    : ([{ to: '/account', icon: 'pen', label: 'menu.become' }] as const)),
  { to: `/people/${profile.handle}`, icon: 'user', label: 'menu.my_page' },
  { to: '/following', icon: 'heart', label: 'nav.following' },
  { to: '/saved', icon: 'bookmark', label: 'nav.saved' },
  { to: '/account', icon: 'key', label: 'action.account' },
]

/**
 * The signed-in reader's own places, behind their name. A native popover: the browser handles Escape,
 * clicks outside and focus, and it draws above the glass without being trapped by it.
 */
export function AccountMenu({ profile, sign_out }: { profile: Profile; sign_out: () => Promise<void> }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const id = useId()
  const menu = useRef<HTMLDivElement>(null)
  const close = () => menu.current?.hidePopover()
  const name = spoken_name(profile.display_name)

  return (
    <>
      <button type="button" className="tool account-trigger" popoverTarget={id} aria-label={`${t('action.account')}: ${name}`}>
        <span className="account-avatar" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
        <Icon name="chevron" size={16} />
      </button>
      <div ref={menu} id={id} popover="auto" className="account-menu lg lg-strong">
        <div className="account-head">
          <strong>{name}</strong>
          <small>@{profile.handle}</small>
        </div>
        <nav aria-label={t('action.account')}>
          {items_for(profile).map((item) => <Link key={item.label} to={item.to} onClick={close}><Icon name={item.icon} />{t(item.label)}</Link>)}
          <button type="button" onClick={() => { close(); void sign_out().then(() => navigate('/')) }}><Icon name="logout" />{t('action.sign_out')}</button>
        </nav>
      </div>
    </>
  )
}
