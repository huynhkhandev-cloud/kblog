import { Link } from 'react-router'
import { useI18n } from '../hooks/useI18n'
import { useAsync } from '../hooks/useAsync'
import { api } from '../lib/api.client'
import { Icon, type IconName } from './Icon'

interface Week { signups: number; first_posts: number; comments: number; reports: number }
interface Briefing {
  name: string
  text: string | null
  facts: { open_reports: number; pending_comments: number; more: boolean; oldest_report_hours: number; week: Week; previous_week: Week }
}
interface Alert { tone: 'urgent' | 'watch' | 'calm'; icon: IconName; text: string; to: string }

const part_of_day = () => { const hour = new Date().getHours(); return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening' }
const DAY_HOURS = 24

/** Warnings come from the numbers alone, never from the model, so they can be relied on. */
function alerts_of({ facts }: Briefing, t: ReturnType<typeof useI18n>['t']): Alert[] {
  const found: Alert[] = []
  if (facts.open_reports > 0) found.push({ tone: facts.oldest_report_hours >= DAY_HOURS ? 'urgent' : 'watch', icon: 'flag', to: '/reports', text: facts.oldest_report_hours >= DAY_HOURS ? t('{n} open reports, the oldest has waited {days} days', { n: facts.open_reports, days: Math.floor(facts.oldest_report_hours / DAY_HOURS) }) : t('{n} open reports', { n: facts.open_reports }) })
  if (facts.pending_comments > 0) found.push({ tone: 'watch', icon: 'comment', to: '/comments', text: t('{n} comments waiting for review', { n: facts.pending_comments }) })
  if (facts.week.reports > facts.previous_week.reports) found.push({ tone: 'watch', icon: 'chart', to: '/activity', text: t('Reports are up: {now} this week, {before} the week before', { now: facts.week.reports, before: facts.previous_week.reports }) })
  if (facts.previous_week.first_posts > 0 && facts.week.first_posts === 0) found.push({ tone: 'watch', icon: 'posts', to: '/activity', text: t('No first posts this week') })
  return found.length ? found : [{ tone: 'calm', icon: 'check', to: '/activity', text: t('Nothing to warn you about') }]
}

/** The site's AI greets the staff member, sums up the week and points at what needs a look. */
export function KatiBriefing({ person }: { person: string }) {
  const { t, lang } = useI18n()
  const briefing = useAsync((signal) => api.get<Briefing>('/console/ai/briefing', { lang, part: part_of_day() }, signal), [lang], true)
  const data = briefing.data
  const name = data?.name ?? 'Kati'
  return (
    <section className="kati lg lg-strong" aria-labelledby="kati-title" aria-busy={briefing.loading}>
      <span className="kati-face" aria-hidden="true"><Icon name="spark" size={30} /></span>
      <div>
        <header>
          <h2 id="kati-title">{t('{name} greets {person}', { name, person })}</h2>
          <span className="kati-badge">AI</span>
          <button type="button" onClick={briefing.reload} disabled={briefing.loading}>{t('Refresh')}</button>
        </header>
        {briefing.loading && !data && <p className="kati-thinking">{t('{name} is reading the numbers…', { name })}</p>}
        {briefing.error && <p className="muted">{t(briefing.error.message)}</p>}
        {data && <p key={data.text} className="kati-text">{data.text ?? t('I could not write a summary just now. The warnings below come straight from the data.')}</p>}
        {data && <ul>{alerts_of(data, t).map((alert) => <li key={alert.text}><Link to={alert.to} data-tone={alert.tone}><Icon name={alert.icon} size={16} />{alert.text}</Link></li>)}</ul>}
      </div>
    </section>
  )
}
