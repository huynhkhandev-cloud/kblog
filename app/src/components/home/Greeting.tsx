import { useI18n } from '../../lib/i18n'
import { spoken_name } from '../../lib/names'

/** The greeting uses the reader's own clock; this only renders in the browser, after the session is known. */
function greeting_key() {
  const hour = new Date().getHours()
  return hour < 12 ? 'home.morning' : hour < 18 ? 'home.afternoon' : 'home.evening'
}

export function Greeting({ name }: { name: string }) {
  const { t, date } = useI18n()
  return (
    <header className="greeting">
      <p className="dateline muted">{date(new Date().toISOString())}</p>
      <h1>{t(greeting_key())} <span className="app-ink">{spoken_name(name)}</span></h1>
    </header>
  )
}
