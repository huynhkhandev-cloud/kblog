import { Link } from 'react-router'
import { can_write } from '../../hooks/useSession'
import type { Profile } from '../../lib/api.types'
import { useI18n } from '../../lib/i18n'
import type { MessageKey } from '../../lib/messages'
import { spoken_name } from '../../lib/names'
import { Avatar } from '../article/Avatar'
import { Icon, type IconName } from '../Icon'

export function Shortcuts({ profile }: { profile: Profile }) {
  const { t } = useI18n()
  const links: { to: string; icon: IconName; label: MessageKey }[] = [
    { to: '/following', icon: 'heart', label: 'nav.following' },
    { to: '/saved', icon: 'bookmark', label: 'nav.saved' },
    ...(can_write(profile) ? [{ to: '/studio', icon: 'pen' as const, label: 'nav.my_posts' as const }] : [{ to: '/account', icon: 'pen' as const, label: 'menu.become' as const }]),
    { to: '/search', icon: 'search', label: 'nav.search' },
    { to: '/account', icon: 'key', label: 'action.account' },
  ]
  return (
    <nav className="shortcuts" aria-label={t('feed.shortcuts')}>
      <Link to={`/people/${profile.handle}`}><Avatar name={profile.display_name} />{spoken_name(profile.display_name)}</Link>
      {links.map((item) => <Link key={item.label} to={item.to}><span className="shortcut-icon"><Icon name={item.icon} /></span>{t(item.label)}</Link>)}
    </nav>
  )
}
