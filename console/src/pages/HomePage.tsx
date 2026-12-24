import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon, type IconName } from '../components/Icon'
import { ErrorNotice } from '../components/State'
import { useAsync, type AsyncState } from '../hooks/useAsync'
import { useSession } from '../hooks/useSession'
import { api } from '../lib/api.client'
import type { AuditEvent, Day, Page, Report, StaffComment, StaffPostRow } from '../lib/api.types'
import '../styles/home.css'

const WEEK = 7
const PREVIEW = 3
const day_ago = (n: number) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10) }
const when = (value: string) => new Date(value).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const greeting = () => { const hour = new Date().getHours(); return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening' }
/** A first page says "at least this many" when there is more. */
const total = <T,>(page?: Page<T>) => (page ? `${page.items.length}${page.next_cursor ? '+' : ''}` : '…')

const METRICS = [
  { key: 'signups', label: 'Signups', icon: 'users', color: '#ff4b0b' },
  { key: 'first_publications', label: 'First posts', icon: 'posts', color: '#2f7cf6' },
  { key: 'comments', label: 'Comments', icon: 'comment', color: '#0f9d8a' },
  { key: 'reports', label: 'Reports', icon: 'flag', color: '#e5a00d' },
] as const

/** What needs a decision, how the week went and what staff did last. */
export function HomePage() {
  const { profile } = useSession()
  const admin = profile?.role === 'admin'
  const reports = useAsync((signal) => api.get<Page<Report>>('/console/reports', { status: 'open' }, signal), [], true)
  const comments = useAsync((signal) => api.get<Page<StaffComment>>('/console/comments', { status: 'pending' }, signal), [], true)
  const posts = useAsync((signal) => api.get<Page<StaffPostRow>>('/console/posts', { status: 'published' }, signal), [], true)
  const activity = useAsync((signal) => api.get<{ days: Day[] }>('/console/analytics', { from: day_ago(WEEK * 2 - 1), to: day_ago(0) }, signal), [], true)
  const audit = useAsync((signal) => (admin ? api.get<Page<AuditEvent>>('/console/audit', {}, signal) : Promise.resolve(undefined)), [admin], true)

  const days = [...(activity.data?.days ?? [])].sort((a, b) => a.day.localeCompare(b.day))
  const waiting = (reports.data?.items.length ?? 0) + (comments.data?.items.length ?? 0)
  const ready = Boolean(reports.data && comments.data)
  const failed = [reports, comments, posts, activity, audit].find((state) => state.error)

  return (
    <div className="home">
      <header className="home-hero">
        <p>{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h1>{greeting()}, {profile?.display_name.split(' ').at(-1)}</h1>
        <p className="home-state" data-clear={ready && waiting === 0 ? '' : undefined}>
          <Icon name={ready && waiting === 0 ? 'check' : 'flag'} size={17} />
          {!ready ? 'Checking the queues…' : waiting === 0 ? 'Nothing is waiting for you.' : `${total(reports.data)} open ${total(reports.data) === '1' ? 'report' : 'reports'} and ${total(comments.data)} ${total(comments.data) === '1' ? 'comment' : 'comments'} to review.`}
        </p>
      </header>

      {failed?.error && <ErrorNotice error={failed.error} retry={failed.reload} />}

      <section className="home-queues" aria-label="Queues">
        <Queue icon="flag" title="Open reports" to="/reports" state={reports} empty="No open reports." row={(report) => <li key={report.id}><strong>{report.reason}</strong><span>{report.target_type} · {when(report.created_at)}</span></li>} />
        <Queue icon="comment" title="Comments to review" to="/comments" state={comments} empty="The comment queue is clear." row={(comment) => <li key={comment.id}><strong>{comment.body}</strong><span>{comment.author.display_name} · {when(comment.created_at)}</span></li>} />
        <Queue icon="posts" title="Latest posts" to="/posts" state={posts} empty="Nothing published yet." row={(post) => <li key={post.card.id}><Link to={`/posts/${post.card.id}`}>{post.card.title}</Link><span>{post.card.author.display_name} · {when(post.card.published_at)}</span></li>} />
      </section>

      <section className="home-metrics" aria-label="This week compared with the week before">
        {METRICS.map((metric) => <Metric key={metric.key} label={metric.label} icon={metric.icon} color={metric.color} values={days.map((day) => day[metric.key])} />)}
      </section>

      <div className="home-bottom">
        {admin && (
          <section className="home-box lg lg-strong">
            <header><h2><Icon name="clock" />Recent staff actions</h2><Link to="/audit">Audit log<Icon name="arrow" size={15} /></Link></header>
            {audit.data?.items.length === 0 && <p className="muted">Nothing recorded yet.</p>}
            <ol className="timeline">
              {audit.data?.items.slice(0, 6).map((event) => <li key={event.id}><strong>{event.action.replaceAll(/[._]/g, ' ')}</strong><span>{event.reason || event.target_type} · {when(event.created_at)}</span></li>)}
            </ol>
          </section>
        )}
        <section className="home-box lg lg-strong">
          <header><h2><Icon name="arrow" />Shortcuts</h2></header>
          <div className="shortcuts">
            <Shortcut to="/activity" icon="chart" label="Daily activity" />
            {admin && <Shortcut to="/users" icon="users" label="Manage users" />}
            {admin && <Shortcut to="/taxonomy/categories" icon="folder" label="Categories" />}
            {admin && <Shortcut to="/taxonomy/tags" icon="tag" label="Tags" />}
            {admin && <Shortcut to="/settings" icon="gear" label="Site settings" />}
          </div>
        </section>
      </div>
    </div>
  )
}

function Queue<T>({ icon, title, to, state, empty, row }: { icon: IconName; title: string; to: string; state: AsyncState<Page<T>>; empty: string; row: (item: T) => ReactNode }) {
  return (
    <article className="home-box lg lg-strong">
      <header><h2><Icon name={icon} />{title}</h2><b className="count">{total(state.data)}</b></header>
      {!state.data && state.loading && <div className="skeleton" />}
      {state.data?.items.length === 0 && <p className="muted">{empty}</p>}
      <ul>{state.data?.items.slice(0, PREVIEW).map(row)}</ul>
      <Link className="more" to={to}>Open<Icon name="arrow" size={15} /></Link>
    </article>
  )
}

/** One number for the last seven days, its change from the seven before, and fourteen days of shape. */
function Metric({ label, icon, color, values }: { label: string; icon: IconName; color: string; values: number[] }) {
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
  const now = sum(values.slice(-WEEK))
  const change = now - sum(values.slice(0, -WEEK))
  const top = Math.max(1, ...values)
  const points = values.map((value, index) => `${(index * 200) / Math.max(1, values.length - 1)},${38 - (value / top) * 34}`).join(' ')
  return (
    <div className="metric lg lg-strong" style={{ '--tone': color } as React.CSSProperties}>
      <p><span><Icon name={icon} size={17} /></span>{label}</p>
      <strong>{values.length ? now : '…'}</strong>
      <small>{change === 0 ? 'Same as the week before' : `${change > 0 ? '▲' : '▼'} ${Math.abs(change)} from the week before`}</small>
      <svg viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true">{values.length > 1 && <><polygon points={`0,40 ${points} 200,40`} /><polyline points={points} /></>}</svg>
    </div>
  )
}

function Shortcut({ to, icon, label }: { to: string; icon: IconName; label: string }) {
  return <Link to={to}><Icon name={icon} />{label}</Link>
}
