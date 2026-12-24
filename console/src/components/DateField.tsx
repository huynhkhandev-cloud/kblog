import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useI18n } from '../hooks/useI18n'
import { Icon } from './Icon'
import '../styles/datefield.css'

/** Dates are `YYYY-MM-DD` in UTC, the same form the API takes, so string order is date order. */
const to_date = (day: string) => new Date(`${day}T00:00:00Z`)
const iso = (date: Date) => date.toISOString().slice(0, 10)
const add_days = (day: string, n: number) => { const d = to_date(day); d.setUTCDate(d.getUTCDate() + n); return iso(d) }
/** Lands on the last day of a shorter month rather than spilling into the next. */
const add_months = (day: string, n: number) => {
  const d = to_date(day)
  const wanted = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + n)
  const length = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(wanted, length))
  return iso(d)
}
const POPOVER_WIDTH = 300
const KEYS: Record<string, (day: string) => string> = {
  ArrowLeft: (day) => add_days(day, -1), ArrowRight: (day) => add_days(day, 1),
  ArrowUp: (day) => add_days(day, -7), ArrowDown: (day) => add_days(day, 7),
  PageUp: (day) => add_months(day, -1), PageDown: (day) => add_months(day, 1),
}

interface Props { label: string; value: string; min: string; max: string; onChange: (day: string) => void }

export function DateField({ label, value, min, max, onChange }: Props) {
  const { t, locale } = useI18n()
  const [open, set_open] = useState(false)
  const [cursor, set_cursor] = useState(value)
  const [align_end, set_align_end] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const clamp = (day: string) => (day < min ? min : day > max ? max : day)
  const format = (day: string, options: Intl.DateTimeFormatOptions) => to_date(day).toLocaleDateString(locale, { ...options, timeZone: 'UTC' })

  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) set_open(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  useEffect(() => { if (open) grid.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus() }, [open, cursor])

  const toggle = () => {
    set_cursor(value)
    set_align_end((trigger.current?.getBoundingClientRect().left ?? 0) + POPOVER_WIDTH > window.innerWidth - 12)
    set_open(!open)
  }
  const close = () => { set_open(false); trigger.current?.focus() }
  const pick = (day: string) => { onChange(day); close() }
  const move = (event: KeyboardEvent) => {
    const step = KEYS[event.key]
    if (!step) return
    event.preventDefault()
    set_cursor(clamp(step(cursor)))
  }

  const first = `${cursor.slice(0, 7)}-01`
  // Six Monday-first weeks, so the calendar never changes height between months.
  const start = add_days(first, -((to_date(first).getUTCDay() + 6) % 7))
  const cells = Array.from({ length: 42 }, (_, index) => add_days(start, index))
  const today = iso(new Date())

  return (
    <div className="datefield" ref={root} onKeyDown={(event) => { if (event.key === 'Escape' && open) { event.stopPropagation(); close() } }}
      onBlur={(event) => { if (event.relatedTarget && !root.current?.contains(event.relatedTarget as Node)) set_open(false) }}>
      <button ref={trigger} type="button" className="datefield-pill" aria-haspopup="dialog" aria-expanded={open} onClick={toggle}>
        <span>{label}</span>
        <strong>{format(value, { day: '2-digit', month: '2-digit', year: 'numeric' })}</strong>
        <Icon name="calendar" size={17} />
      </button>
      {open && (
        <div className="calendar" role="dialog" aria-label={label} data-end={align_end ? '' : undefined}>
          <header>
            <button type="button" aria-label={t('Previous month')} disabled={first <= min} onClick={() => set_cursor(clamp(add_months(cursor, -1)))}><Icon name="arrow" size={16} /></button>
            <strong aria-live="polite">{format(first, { month: 'long', year: 'numeric' })}</strong>
            <button type="button" aria-label={t('Next month')} disabled={add_months(first, 1) > max} onClick={() => set_cursor(clamp(add_months(cursor, 1)))}><Icon name="arrow" size={16} /></button>
          </header>
          <div className="weekdays" aria-hidden="true">{cells.slice(0, 7).map((day) => <span key={day}>{format(day, { weekday: 'narrow' })}</span>)}</div>
          <div className="month" ref={grid} onKeyDown={move}>
            {cells.map((day) => (
              <button key={day} type="button" tabIndex={day === cursor ? 0 : -1} disabled={day < min || day > max}
                data-outside={day.slice(0, 7) !== first.slice(0, 7) ? '' : undefined} aria-current={day === today ? 'date' : undefined}
                aria-pressed={day === value} aria-label={format(day, { day: 'numeric', month: 'long', year: 'numeric' })} onClick={() => pick(day)}>
                {Number(day.slice(8))}
              </button>
            ))}
          </div>
          <footer><button type="button" disabled={today < min || today > max} onClick={() => pick(today)}>{t('Today')}</button></footer>
        </div>
      )}
    </div>
  )
}
