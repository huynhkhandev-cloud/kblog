import { useState } from 'react'
import { Link } from 'react-router'
import { ErrorNotice, Skeletons } from '../components/State'
import { VolumeChart } from '../components/VolumeChart'
import { useAsync } from '../hooks/useAsync'
import { api } from '../lib/api.client'
import type { Day } from '../lib/api.types'
import { useI18n } from '../hooks/useI18n'

const iso = (date: Date) => date.toISOString().slice(0, 10)
const days_ago = (n: number) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - n); return iso(d) }

export function DashboardPage() {
  const { t } = useI18n()
  const [from, set_from] = useState(days_ago(6))
  const [to, set_to] = useState(iso(new Date()))
  const data = useAsync((signal) => api.get<{ days: Day[] }>('/console/analytics', { from, to }, signal), [from, to], true)
  const days = data.data?.days ?? []
  const total = (key: keyof Omit<Day, 'day'>) => days.reduce((sum, day) => sum + day[key], 0)
  const today = iso(new Date())

  return (
    <div className="stack">
      <h1>{t('Daily activity')}</h1>
      <form className="row" onSubmit={(event) => event.preventDefault()}>
        <div className="field"><label htmlFor="from">{t('From')}</label><input id="from" type="date" value={from} max={to} min={days_ago(90)} onChange={(event) => set_from(event.target.value)} /></div>
        <div className="field"><label htmlFor="to">{t('To (UTC)')}</label><input id="to" type="date" value={to} min={from} max={today} onChange={(event) => set_to(event.target.value)} /></div>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => { set_from(days_ago(6)); set_to(today) }}>{t('Reset')}</button>
      </form>
      {data.error && <ErrorNotice error={data.error} retry={data.reload} />}
      {data.loading && days.length === 0 && <Skeletons count={1} />}
      {days.length > 0 && (
        <>
          <div className="grid-cards">
            <Tile label={t('Signups')} value={total('signups')} />
            <Tile label={t('First publications')} value={total('first_publications')} />
            <Tile label={t('Comments')} value={total('comments')} to="/comments" />
            <Tile label={t('Reports opened')} value={total('reports')} to="/reports" />
          </div>
          <VolumeChart days={days} />
          <div className="panel lg" style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <caption className="sr-only">{t('Daily counts, UTC')}</caption>
              <thead><tr><th scope="col" align="left">{t('Date')}</th><th scope="col" align="right">{t('Signups')}</th><th scope="col" align="right">{t('First posts')}</th><th scope="col" align="right">{t('Comments')}</th><th scope="col" align="right">{t('Reports')}</th></tr></thead>
              <tbody>
                {days.map((day) => (
                  <tr key={day.day}>
                    <th scope="row" align="left">{day.day}{day.day === today && <span className="hint"> {t('(today, partial)')}</span>}</th>
                    <td align="right">{day.signups}</td><td align="right">{day.first_publications}</td><td align="right">{day.comments}</td><td align="right">{day.reports}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}

function Tile({ label, value, to }: { label: string; value: number; to?: string }) {
  const { t } = useI18n()
  return (
    <div className="panel lg">
      <p className="muted" style={{ margin: 0 }}>{label}</p>
      <p style={{ fontSize: '2.4rem', fontWeight: 800, letterSpacing: '-0.03em', margin: '4px 0' }}>{value}</p>
      {to && <Link to={to}>{t('Open queue')}</Link>}
    </div>
  )
}
