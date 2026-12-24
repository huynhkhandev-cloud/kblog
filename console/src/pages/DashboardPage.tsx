import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { KatiSafety, type Level } from '../components/KatiSafety'
import { DateField } from '../components/DateField'
import { Icon, type IconName } from '../components/Icon'
import { ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { useI18n } from '../hooks/useI18n'
import { api } from '../lib/api.client'
import type { Day } from '../lib/api.types'
import '../styles/activity.css'

const METRICS = [
  { key: 'signups', label: 'Signups', icon: 'users', to: undefined },
  { key: 'first_publications', label: 'First publications', icon: 'posts', to: '/posts' },
  { key: 'comments', label: 'Comments', icon: 'comment', to: '/comments' },
  { key: 'reports', label: 'Reports opened', icon: 'flag', to: '/reports' },
] as const satisfies readonly { key: keyof Omit<Day, 'day'>; label: string; icon: IconName; to: string | undefined }[]
const PRESETS = [7, 14, 30, 90] as const

interface Signal { key: 'open_reports' | 'pending_comments' | 'signup_spike' | 'comment_spike'; level: 'high' | 'watch'; count: number; day?: string }
interface ActivitySafety { name: string; level: Level; summary: string | null; signals: Signal[] }
const SIGNALS: Record<Signal['key'], { text: string; to: string }> = {
  open_reports: { text: '{n} open reports', to: '/reports' },
  pending_comments: { text: '{n} comments waiting for review', to: '/comments' },
  signup_spike: { text: 'Sign-up spike: {n} in one day', to: '/users' },
  comment_spike: { text: 'Comment spike: {n} in one day', to: '/comments' },
}

const iso = (date: Date) => date.toISOString().slice(0, 10)
const days_ago = (n: number) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - n); return iso(d) }

export function DashboardPage() {
  const { t, lang, locale } = useI18n()
  const today = iso(new Date())
  const [from, set_from] = useState(days_ago(6))
  const [to, set_to] = useState(today)
  const [metric, set_metric] = useState<(typeof METRICS)[number]['key']>('signups')
  const data = useAsync((signal) => api.get<{ days: Day[] }>('/console/analytics', { from, to }, signal), [from, to], true)
  const days = data.data?.days ?? []
  const safety = useAsync((signal) => api.get<ActivitySafety>('/console/ai/safety/activity', { from, to, lang }, signal), [from, to, lang], true)
  const shown = METRICS.find((entry) => entry.key === metric) ?? METRICS[0]
  const total = (key: keyof Omit<Day, 'day'>) => days.reduce((sum, day) => sum + day[key], 0)
  const peak_of = (key: keyof Omit<Day, 'day'>) => Math.max(1, ...days.map((day) => day[key]))
  const best = days.reduce<Day | undefined>((top, day) => (day[metric] > (top?.[metric] ?? 0) ? day : top), undefined)
  const short = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'numeric', timeZone: 'UTC' })
  const long = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' })
  const preset = to === today ? PRESETS.find((n) => from === days_ago(n - 1)) : undefined
  // Long ranges cannot label every bar: keep about seven dates.
  const every = Math.max(1, Math.ceil(days.length / 7))

  return (
    <div className="activity">
      <header className="activity-head">
        <div>
          <h1>{t('Daily activity')}</h1>
          <p>{days.length > 0 ? `${long(days[0]!.day)} – ${long(days[days.length - 1]!.day)} · UTC` : 'UTC'}</p>
        </div>
        <div className="ranges lg-track" role="group" aria-label={t('Range')}>
          {PRESETS.map((n) => <button key={n} type="button" className={preset === n ? 'lg-thumb' : undefined} aria-pressed={preset === n} onClick={() => { set_from(days_ago(n - 1)); set_to(today) }}>{t('{n} days', { n })}</button>)}
        </div>
        <div className="dates">
          <DateField label={t('From')} value={from} min={days_ago(90)} max={to} onChange={set_from} />
          <DateField label={t('To (UTC)')} value={to} min={from} max={today} onChange={set_to} />
        </div>
      </header>

      <KatiSafety name={safety.data?.name ?? 'Kati'} level={safety.data?.level} summary={safety.data?.summary} loading={safety.loading} error={safety.error?.message} reload={safety.reload}>
        {safety.data && safety.data.signals.length > 0 && (
          <ul className="warnings">
            {safety.data.signals.map((signal) => (
              <li key={signal.key} data-level={signal.level}>
                <Link to={SIGNALS[signal.key].to}><i aria-hidden="true" /><span>{t(SIGNALS[signal.key].text, { n: signal.count })}{signal.day && <small>{long(signal.day)}</small>}</span></Link>
              </li>
            ))}
          </ul>
        )}
      </KatiSafety>

      {data.error && <ErrorNotice error={data.error} retry={data.reload} />}
      {data.loading && days.length === 0 && <Skeletons count={2} />}

      {days.length > 0 && (
        <>
          <section className="stage lg lg-strong" aria-label={t(shown.label)}>
            <div className="picks">
              {METRICS.map((entry) => (
                <button key={entry.key} type="button" aria-pressed={metric === entry.key} onClick={() => set_metric(entry.key)}>
                  <span className="pick-tile" aria-hidden="true"><Icon name={entry.icon} size={20} /></span>
                  <span>{t(entry.label)}</span>
                  <strong>{total(entry.key)}</strong>
                  <span className="spark" aria-hidden="true">{days.slice(-14).map((day) => <i key={day.day} style={{ height: `${Math.max(8, (day[entry.key] / peak_of(entry.key)) * 100)}%` }} />)}</span>
                </button>
              ))}
            </div>

            <div className="chart">
              <dl>
                <div><dt>{t('Average per day')}</dt><dd>{(total(metric) / days.length).toLocaleString(locale, { maximumFractionDigits: 1 })}</dd></div>
                <div><dt>{t('Busiest day')}</dt><dd>{best ? `${long(best.day)} · ${best[metric]}` : '—'}</dd></div>
                {shown.to && <Link to={shown.to}>{t('Open queue')}<Icon name="arrow" size={15} /></Link>}
              </dl>
              <ol key={`${metric}-${from}-${to}`} data-dense={days.length > 31 ? '' : undefined} aria-label={t('{label} per day', { label: t(shown.label) })}>
                {days.map((day, index) => (
                  <li key={day.day} data-best={day === best ? '' : undefined} title={`${long(day.day)}: ${day[metric]}`} style={{ '--n': index } as CSSProperties}>
                    <span className="column">
                      {days.length <= 14 && <b>{day[metric]}</b>}
                      <i style={{ height: `${(day[metric] / peak_of(metric)) * 82}%` }} />
                    </span>
                    <small>{(days.length - 1 - index) % every === 0 ? short(day.day) : ''}</small>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <section className="ledger-days lg" aria-labelledby="ledger-title">
            <header><h2 id="ledger-title">{t('Day by day')}</h2><span>{t('Newest first')}</span></header>
            <div className="scroll">
              <table>
                <caption className="sr-only">{t('Daily counts, UTC')}</caption>
                <thead><tr><th scope="col">{t('Date')}</th>{METRICS.map((entry) => <th key={entry.key} scope="col">{t(entry.label)}</th>)}</tr></thead>
                <tbody>
                  {[...days].reverse().map((day) => (
                    <tr key={day.day}>
                      <th scope="row">{long(day.day)}{day.day === today && <em>{t('Today')}</em>}</th>
                      {METRICS.map((entry) => <td key={entry.key}><span data-zero={day[entry.key] === 0 ? '' : undefined} style={{ '--heat': day[entry.key] / peak_of(entry.key) } as CSSProperties}>{day[entry.key]}</span></td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
