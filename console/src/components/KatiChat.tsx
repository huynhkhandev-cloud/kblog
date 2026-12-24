import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useI18n } from '../hooks/useI18n'
import { useAsync } from '../hooks/useAsync'
import { api } from '../lib/api.client'
import { Icon, type IconName } from './Icon'
import '../styles/chat.css'

interface Week { signups: number; first_posts: number; comments: number; reports: number }
interface Briefing {
  name: string
  text: string | null
  facts: { open_reports: number; pending_comments: number; more: boolean; oldest_report_hours: number; week: Week; previous_week: Week }
}
interface Alert { tone: 'urgent' | 'watch' | 'calm'; icon: IconName; text: string; to: string }
interface Message { role: 'user' | 'assistant'; content: string }

const DAY_HOURS = 24
const HISTORY = 8
const SEEN = 'kbog-kati-seen'
const QUICK = ['What needs my attention?', 'How was this week?', 'What should I do first?']
const part_of_day = () => { const hour = new Date().getHours(); return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening' }

/** Warnings come from the numbers alone, never from the model, so they can be relied on. */
function alerts_of({ facts }: Briefing, t: ReturnType<typeof useI18n>['t']): Alert[] {
  const found: Alert[] = []
  if (facts.open_reports > 0) found.push({ tone: facts.oldest_report_hours >= DAY_HOURS ? 'urgent' : 'watch', icon: 'flag', to: '/reports', text: facts.oldest_report_hours >= DAY_HOURS ? t('{n} open reports, the oldest has waited {days} days', { n: facts.open_reports, days: Math.floor(facts.oldest_report_hours / DAY_HOURS) }) : t('{n} open reports', { n: facts.open_reports }) })
  if (facts.pending_comments > 0) found.push({ tone: 'watch', icon: 'comment', to: '/comments', text: t('{n} comments waiting for review', { n: facts.pending_comments }) })
  if (facts.week.reports > facts.previous_week.reports) found.push({ tone: 'watch', icon: 'chart', to: '/activity', text: t('Reports are up: {now} this week, {before} the week before', { now: facts.week.reports, before: facts.previous_week.reports }) })
  if (facts.previous_week.first_posts > 0 && facts.week.first_posts === 0) found.push({ tone: 'watch', icon: 'posts', to: '/activity', text: t('No first posts this week') })
  return found
}

/** A chat head in the corner: the site's AI greets, warns and answers questions about the queues. */
export function KatiChat({ person }: { person: string }) {
  const { t, lang } = useI18n()
  const briefing = useAsync((signal) => api.get<Briefing>('/console/ai/briefing', { lang, part: part_of_day() }, signal), [lang], true)
  // It pops open by itself once per browser session; after that the badge does the calling.
  const [open, set_open] = useState(() => !sessionStorage.getItem(SEEN))
  const [messages, set_messages] = useState<Message[]>([])
  const [draft, set_draft] = useState('')
  const [busy, set_busy] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const data = briefing.data
  const name = data?.name ?? 'Kati'
  const alerts = data ? alerts_of(data, t) : []
  const typing = busy || (briefing.loading && !data)

  useEffect(() => { sessionStorage.setItem(SEEN, '1') }, [])
  useEffect(() => { if (open) end.current?.scrollIntoView({ block: 'nearest' }) }, [open, messages, typing, data])

  const ask = async (question: string) => {
    const content = question.trim()
    if (!content || busy) return
    const history: Message[] = [...messages, { role: 'user', content }]
    set_messages(history); set_draft(''); set_busy(true)
    let reply: string | null = null
    try { reply = (await api.post<{ text: string | null }>('/console/ai/chat', { lang, messages: history.slice(-HISTORY) }))?.text ?? null } catch { reply = null }
    set_messages([...history, { role: 'assistant', content: reply ?? t('I cannot answer just now. Try again in a minute.') }])
    set_busy(false)
  }
  const submit = (event: FormEvent) => { event.preventDefault(); void ask(draft) }

  return (
    <div className="chat">
      {open && (
        <section className="chat-window" role="dialog" aria-label={name} onKeyDown={(event) => { if (event.key === 'Escape') set_open(false) }}>
          <header>
            <span className="chat-face" aria-hidden="true"><Icon name="spark" size={20} /></span>
            <p><strong>{name} <b>AI</b></strong><small>{t('Online')}</small></p>
            <button type="button" onClick={briefing.reload} disabled={briefing.loading} aria-label={t('Refresh')} title={t('Refresh')}><Icon name="clock" size={17} /></button>
            <button type="button" onClick={() => set_open(false)} aria-label={t('Close chat')} title={t('Close chat')}><Icon name="close" size={17} /></button>
          </header>
          <div className="chat-log" aria-live="polite">
            {data && <>
              <p className="bubble">{t('Hi {person}, I am {name}.', { person, name })}</p>
              <p className="bubble">{data.text ?? t('I could not write a summary just now. The warnings below come straight from the data.')}</p>
              {alerts.map((alert) => <Link key={alert.text} className="bubble alert" data-tone={alert.tone} to={alert.to} onClick={() => set_open(false)}><Icon name={alert.icon} size={18} /><span>{alert.text}</span><Icon name="arrow" size={15} /></Link>)}
              {alerts.length === 0 && <p className="bubble alert" data-tone="calm"><Icon name="check" size={18} /><span>{t('Nothing to warn you about')}</span></p>}
            </>}
            {briefing.error && <p className="bubble">{t(briefing.error.message)}</p>}
            {messages.map((message, index) => <p key={index} className={message.role === 'user' ? 'bubble mine' : 'bubble'}>{message.content}</p>)}
            {typing && <p className="bubble typing" aria-label={t('{name} is typing', { name })}><i /><i /><i /></p>}
            <div ref={end} />
          </div>
          <div className="chat-quick">{QUICK.map((question) => <button key={question} type="button" disabled={busy} onClick={() => void ask(t(question))}>{t(question)}</button>)}</div>
          <form onSubmit={submit}>
            <input value={draft} maxLength={500} onChange={(event) => set_draft(event.target.value)} placeholder={t('Message {name}…', { name })} aria-label={t('Message {name}…', { name })} autoFocus />
            <button type="submit" disabled={busy || !draft.trim()} aria-label={t('Send')}><Icon name="send" size={18} /></button>
          </form>
        </section>
      )}
      <button type="button" className="chat-head" data-urgent={alerts.some((alert) => alert.tone === 'urgent') ? '' : undefined} onClick={() => set_open(!open)} aria-expanded={open} aria-label={t('Chat with {name}', { name })}>
        <Icon name={open ? 'close' : 'spark'} size={26} />
        {!open && alerts.length > 0 && <b>{alerts.length}</b>}
      </button>
    </div>
  )
}
