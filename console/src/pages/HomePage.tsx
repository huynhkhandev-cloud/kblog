import { useState } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import { ErrorNotice } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { useSession } from '../hooks/useSession'
import { api } from '../lib/api.client'
import type { AuditEvent, Day, Page, Report, StaffComment, StaffPostRow } from '../lib/api.types'
import '../styles/home.css'
import { useI18n } from '../hooks/useI18n'

const WEEK = 7
const PREVIEW = 4
const day_ago = (n: number) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10) }
const when = (value: string, locale: string) => new Date(value).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const greeting = () => { const hour = new Date().getHours(); return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening' }
/** A first page says "at least this many" when there is more. */
const total = <T,>(page?: Page<T>) => (page ? `${page.items.length}${page.next_cursor ? '+' : ''}` : '…')

const METRICS = [
  { key: 'signups', label: 'Signups', icon: 'users', color: '#ff4b0b' },
  { key: 'first_publications', label: 'First posts', icon: 'posts', color: '#2f7cf6' },
  { key: 'comments', label: 'Comments', icon: 'comment', color: '#0f9d8a' },
  { key: 'reports', label: 'Reports', icon: 'flag', color: '#e5a00d' },
] as const

const short_day = (day: string, locale: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' })
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)

/** What needs a decision, how the week went and what happened last. */
export function HomePage() {
  const { t, locale } = useI18n()
  const { profile } = useSession()
  const admin = profile?.role === 'admin'
  const reports = useAsync((signal) => api.get<Page<Report>>('/console/reports', { status: 'open' }, signal), [], true)
  const comments = useAsync((signal) => api.get<Page<StaffComment>>('/console/comments', { status: 'pending' }, signal), [], true)
  const posts = useAsync((signal) => api.get<Page<StaffPostRow>>('/console/posts', { status: 'published' }, signal), [], true)
  const activity = useAsync((signal) => api.get<{ days: Day[] }>('/console/analytics', { from: day_ago(WEEK * 2 - 1), to: day_ago(0) }, signal), [], true)
  const audit = useAsync((signal) => (admin ? api.get<Page<AuditEvent>>('/console/audit', {}, signal) : Promise.resolve(undefined)), [admin], true)

  const [queue, set_queue] = useState<'reports' | 'comments'>('reports')
  const [metric, set_metric] = useState<(typeof METRICS)[number]['key']>('signups')

  const days = [...(activity.data?.days ?? [])].sort((a, b) => a.day.localeCompare(b.day))
  const open = reports.data?.items.length ?? 0
  const pending = comments.data?.items.length ?? 0
  const waiting = open + pending
  const ready = Boolean(reports.data && comments.data)
  const clear = ready && waiting === 0
  const more = Boolean(reports.data?.next_cursor || comments.data?.next_cursor)
  const failed = [reports, comments, posts, activity, audit].find((state) => state.error)
  const shown = METRICS.find((entry) => entry.key === metric) ?? METRICS[0]
  const values = days.map((day) => day[metric])
  const peak = Math.max(1, ...values)

  return (
    <div className="home">
      {failed?.error && <ErrorNotice error={failed.error} retry={failed.reload} />}

      <section className="deck" aria-labelledby="deck-title">
        <div>
          <p>{new Date().toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 id="deck-title">{t(greeting())},<br />{profile?.display_name.split(' ').at(-1)}.</h1>
          <p>{t(!ready ? 'Checking the queues…' : clear ? 'Nothing is waiting for you.' : 'Some things need a decision.')}</p>
          {ready && !clear && <Link className="btn btn-primary" to={open ? '/reports' : '/comments'}>{t('Start reviewing')}<Icon name="arrow" size={18} /></Link>}
        </div>
        <div className="dial" data-clear={clear ? '' : undefined} style={{ '--share': waiting ? `${(open / waiting) * 360}deg` : '0deg' } as React.CSSProperties}>
          <span>
            {clear ? <Icon name="check" size={54} /> : <strong>{ready ? `${waiting}${more ? '+' : ''}` : '…'}</strong>}
            <small>{t(clear ? 'All clear' : 'waiting')}</small>
          </span>
        </div>
        <ul className="deck-legend">
          <li><Link to="/reports"><i style={{ background: '#ff6a1a' }} />{t('Open reports')}<b>{total(reports.data)}</b></Link></li>
          <li><Link to="/comments"><i style={{ background: '#2fd0bd' }} />{t('Comments to review')}<b>{total(comments.data)}</b></Link></li>
        </ul>
      </section>

      <section className="inbox lg lg-strong" aria-labelledby="inbox-title">
        <header>
          <h2 id="inbox-title">{t('Next up')}</h2>
          <div className="seg" role="group" aria-label={t('Queue')}>
            <button type="button" aria-pressed={queue === 'reports'} onClick={() => set_queue('reports')}>{t('Reports')}</button>
            <button type="button" aria-pressed={queue === 'comments'} onClick={() => set_queue('comments')}>{t('Comments')}</button>
          </div>
        </header>
        <ul>
          {queue === 'reports' && reports.data?.items.slice(0, PREVIEW).map((report) => (
            <li key={report.id}><Link to="/reports"><span className="tile" style={{ background: '#ff4b0b' }}><Icon name="flag" size={18} /></span><span><strong>{t(report.reason)}</strong><small>{t('Reported {target}', { target: t(report.target_type) })} · {when(report.created_at, locale)}</small></span><Icon name="arrow" size={16} /></Link></li>
          ))}
          {queue === 'comments' && comments.data?.items.slice(0, PREVIEW).map((comment) => (
            <li key={comment.id}><Link to="/comments"><span className="tile" style={{ background: '#0f9d8a' }}>{comment.author.display_name.charAt(0).toUpperCase()}</span><span><strong>{comment.body}</strong><small>{comment.author.display_name} · {when(comment.created_at, locale)}</small></span><Icon name="arrow" size={16} /></Link></li>
          ))}
        </ul>
        {(queue === 'reports' ? reports : comments).data?.items.length === 0 && (
          <div className="inbox-empty"><span><Icon name="check" size={30} /></span><p>{t(queue === 'reports' ? 'No open reports.' : 'The comment queue is clear.')}</p></div>
        )}
      </section>

      <section className="pulse lg lg-strong" aria-labelledby="pulse-title" style={{ '--tone': shown.color } as React.CSSProperties}>
        <header><h2 id="pulse-title">{t('Last 14 days')}</h2><Link to="/activity">{t('Full table')}<Icon name="arrow" size={15} /></Link></header>
        <div className="pulse-tabs" role="group" aria-label={t('Measure')}>
          {METRICS.map((entry) => {
            const series = days.map((day) => day[entry.key])
            const now = sum(series.slice(-WEEK))
            const change = now - sum(series.slice(0, -WEEK))
            return (
              <button key={entry.key} type="button" aria-pressed={metric === entry.key} onClick={() => set_metric(entry.key)} style={{ '--tone': entry.color } as React.CSSProperties}>
                <span><Icon name={entry.icon} size={16} />{t(entry.label)}</span>
                <strong>{days.length ? now : '…'}</strong>
                <small>{change === 0 ? t('no change') : `${change > 0 ? '▲' : '▼'} ${Math.abs(change)}`} {t('this week')}</small>
              </button>
            )
          })}
        </div>
        <ol className="bars" aria-label={t('{label} per day', { label: t(shown.label) })}>
          {days.map((day, index) => (
            <li key={day.day} data-week={index >= days.length - WEEK ? '' : undefined} title={`${short_day(day.day, locale)}: ${day[metric]}`}>
              <b>{day[metric]}</b>
              <i style={{ height: `${(day[metric] / peak) * 100}%` }} />
              <small>{Number(day.day.slice(-2))}</small>
            </li>
          ))}
        </ol>
      </section>

      <section className="shelf lg lg-strong" aria-labelledby="shelf-title">
        <header><h2 id="shelf-title">{t('Fresh on kbog')}</h2><Link to="/posts">{t('All posts')}<Icon name="arrow" size={15} /></Link></header>
        {posts.data?.items.length === 0 && <p className="muted">{t('Nothing published yet.')}</p>}
        <ul>
          {posts.data?.items.slice(0, PREVIEW).map((post, index) => (
            <li key={post.card.id}><Link to={`/posts/${post.card.id}`}><span className="tile" style={{ background: METRICS[index % METRICS.length]!.color }}>{post.card.title.charAt(0).toUpperCase()}</span><span><strong>{post.card.title}</strong><small>{post.card.author.display_name} · {when(post.card.published_at, locale)}</small></span></Link></li>
          ))}
        </ul>
      </section>

      {admin && (
        <section className="log lg lg-strong" aria-labelledby="log-title">
          <header><h2 id="log-title">{t('Staff trail')}</h2><Link to="/audit">{t('Audit log')}<Icon name="arrow" size={15} /></Link></header>
          {audit.data?.items.length === 0 && <p className="muted">{t('Nothing recorded yet.')}</p>}
          <ol>
            {audit.data?.items.slice(0, 5).map((event) => <li key={event.id}><strong>{event.action.replaceAll(/[._]/g, ' ')}</strong><small>{event.reason || event.target_type} · {when(event.created_at, locale)}</small></li>)}
          </ol>
        </section>
      )}
    </div>
  )
}
