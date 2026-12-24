import type { ReactNode } from 'react'
import { useI18n } from '../hooks/useI18n'
import '../styles/safety.css'

export type Level = 'safe' | 'watch' | 'risk'
const LEVELS: Record<Level, string> = { safe: 'Looks safe', watch: 'Worth a look', risk: 'Needs action' }

interface Props {
  name: string
  level?: Level
  summary?: string | null
  note?: string
  loading: boolean
  error?: string
  reload: () => void
  children?: ReactNode
}

/** Kati's safety reading of a page: a level, a few sentences and the warnings behind them. */
export function KatiSafety({ name, level, summary, note, loading, error, reload, children }: Props) {
  const { t } = useI18n()
  return (
    <section className="safety lg lg-strong" data-level={loading ? undefined : level} aria-busy={loading}>
      <header>
        <span className="safety-face" aria-hidden="true">{name.charAt(0)}</span>
        <div>
          <h2>{t('{name} on safety', { name })}</h2>
          <small>{t('AI advice, you decide')}{note ? ` · ${note}` : ''}</small>
        </div>
        {!loading && level && <b className="safety-level">{t(LEVELS[level])}</b>}
        <button type="button" onClick={reload} disabled={loading}>{t('Refresh')}</button>
      </header>
      {loading && <p className="safety-wait">{t('{name} is reviewing…', { name })}</p>}
      {!loading && error && <p className="safety-wait">{t(error)}</p>}
      {!loading && !error && <p>{summary ?? t('I could not write a review just now. The warnings below come straight from the data.')}</p>}
      {!loading && children}
    </section>
  )
}
