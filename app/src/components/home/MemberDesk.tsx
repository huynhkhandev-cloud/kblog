import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { useAsync } from '../../hooks/useAsync'
import { can_write } from '../../hooks/useSession'
import { api } from '../../lib/api.client'
import type { OwnSummary, Page, PostCard, Profile } from '../../lib/api.types'
import { useI18n } from '../../lib/i18n'
import { Icon, type IconName } from '../Icon'

interface Tile { to: string; icon: IconName; hue: number; title: string; note: string }

/** The greeting uses the reader's own clock; this only renders in the browser, after the session is known. */
function greeting_key() {
  const hour = new Date().getHours()
  return hour < 12 ? 'desk.morning' : hour < 18 ? 'desk.afternoon' : 'desk.evening'
}

/** Company accounts arrive as "4870_Name"; greet the name, not the staff number. */
const spoken_name = (name: string): string => name.replace(/^\d+[_\s-]+/, '') || name

/** What a signed-in reader sees first: their name, their unfinished work and the way back to their own lists. */
export function MemberDesk({ profile, following }: { profile: Profile; following: readonly PostCard[] }) {
  const { t, date } = useI18n()
  const writer = can_write(profile)
  const saved = useAsync((signal) => api.get<Page<PostCard>>('/me/bookmarks', undefined, signal), [profile.id])
  const drafts = useAsync(
    (signal) => (writer ? api.get<Page<OwnSummary>>('/me/posts', { status: 'draft' }, signal) : Promise.resolve<Page<OwnSummary>>({ items: [], next_cursor: null })),
    [profile.id, writer],
  )
  const draft = drafts.data?.items[0]

  const write: Tile = writer
    ? { to: draft ? `/studio/${draft.id}` : '/studio/new', icon: 'pen', hue: 18, title: draft ? t('desk.continue') : t('desk.write'), note: draft ? `${draft.title || t('desk.untitled')} · ${date(draft.updated_at)}` : t('desk.write_note') }
    : { to: '/account', icon: 'pen', hue: 18, title: t('desk.become'), note: t('desk.become_note') }
  const tiles: Tile[] = [
    write,
    { to: '/following', icon: 'heart', hue: 340, title: t('nav.following'), note: following[0]?.title ?? t('desk.following_empty') },
    { to: '/saved', icon: 'bookmark', hue: 212, title: t('nav.saved'), note: saved.data?.items[0]?.title ?? t('desk.saved_empty') },
    writer
      ? { to: '/studio', icon: 'clock', hue: 172, title: t('nav.my_posts'), note: t('desk.posts_note') }
      : { to: '/account', icon: 'user', hue: 172, title: t('action.account'), note: `@${profile.handle}` },
  ]

  return (
    <header className="desk-head">
      <p className="dateline muted">{date(new Date().toISOString())}</p>
      <h1>{t(greeting_key())} <span className="app-ink">{spoken_name(profile.display_name)}</span></h1>
      <ul className="desk-tiles">
        {tiles.map((tile) => (
          <li key={tile.title} style={{ '--hue': tile.hue } as CSSProperties}>
            <Link className="desk-card lg lg-strong" to={tile.to}>
              <span className="desk-icon"><Icon name={tile.icon} size={22} /></span>
              <span className="desk-text"><strong>{tile.title}</strong><small>{tile.note}</small></span>
              <Icon name="arrow" className="icon desk-go" />
            </Link>
          </li>
        ))}
      </ul>
    </header>
  )
}
