import { Link, NavLink } from 'react-router'
import { can_write } from '../hooks/useSession'
import type { Profile } from '../lib/api.types'
import { useI18n } from '../lib/i18n'
import type { MessageKey } from '../lib/messages'
import { Icon, type IconName } from './Icon'
import './sidebar.css'

interface Item { to: string; icon: IconName; label: MessageKey }

/** The member's way around, on every page wide enough to hold it. */
export function Sidebar({ profile }: { profile: Profile }) {
  const { t } = useI18n()
  const writer = can_write(profile)
  const main: Item[] = [
    { to: '/', icon: 'home', label: 'side.home' },
    ...(writer ? [{ to: '/studio/new', icon: 'pen' as const, label: 'editor.create' as const }, { to: '/studio', icon: 'posts' as const, label: 'nav.my_posts' as const }] : []),
    { to: '/search', icon: 'compass', label: 'side.explore' },
    { to: '/following', icon: 'heart', label: 'nav.following' },
    { to: '/saved', icon: 'bookmark', label: 'nav.saved' },
    { to: `/people/${profile.handle}`, icon: 'user', label: 'menu.my_page' },
  ]
  const item = ({ to, icon, label }: Item) => <NavLink key={to} to={to} end={to === '/' || to === '/studio'}><Icon name={icon} size={21} /><span>{t(label)}</span></NavLink>

  return (
    <aside className="sidebar lg lg-strong">
      <nav aria-label={t('feed.shortcuts')}>
        {main.map(item)}
        <hr />
        {item({ to: '/account', icon: 'gear', label: 'side.settings' })}
      </nav>
      <Link className="side-promo" to={writer ? '/studio/new' : '/account'}>
        <span aria-hidden="true">✦</span>
        <strong>{t(writer ? 'side.promo' : 'menu.become')}</strong>
        <Icon name="arrow" size={18} />
      </Link>
    </aside>
  )
}
