import { useState } from 'react'
import { api, ApiError } from '../../lib/api.client'
import { useI18n } from '../../lib/i18n'
import { Icon } from '../Icon'
import './ai-assist.css'

export interface Written { title: string; markdown: string }

interface AiAssistProps {
  /** What is already written, offered for a rewrite. */
  current: string
  format: 'article' | 'post'
  on_use: (written: Written) => void
}

/** Kati drafts from an idea or polishes the draft. Nothing changes until the writer takes the suggestion. */
export function AiAssist({ current, format, on_use }: AiAssistProps) {
  const { t, language } = useI18n()
  const [idea, set_idea] = useState('')
  const [busy, set_busy] = useState(false)
  const [error, set_error] = useState('')
  const [written, set_written] = useState<Written>()

  const ask = async (mode: 'idea' | 'rewrite') => {
    set_busy(true)
    set_error('')
    set_written(undefined)
    try {
      set_written(await api.post<Written>('/me/ai/write', { mode, format, lang: language, text: mode === 'idea' ? idea.trim() : current.slice(0, 8000) }))
    } catch (failure) {
      set_error(failure instanceof ApiError ? failure.message : t('dock.failed'))
    } finally {
      set_busy(false)
    }
  }

  return (
    <div className="ai-assist">
      <textarea aria-label={t('ai.idea')} placeholder={t('ai.idea')} value={idea} rows={2} maxLength={8000} onChange={(event) => set_idea(event.target.value)} />
      <div className="ai-buttons">
        <button type="button" className="btn btn-primary btn-small" disabled={busy || idea.trim().length < 3} onClick={() => void ask('idea')}>{t('ai.from_idea')}</button>
        <button type="button" className="btn btn-ghost btn-small" disabled={busy || current.trim().length < 3} onClick={() => void ask('rewrite')}>{t('ai.rewrite')}</button>
      </div>
      {busy && <p className="ai-note" role="status"><span className="ai-spark" aria-hidden="true">✦</span>{t('ai.working')}</p>}
      {error && <p className="notice error" role="alert">{error}</p>}
      {written && (
        <div className="ai-result">
          <strong>{written.title}</strong>
          <p>{written.markdown.replace(/^#+\s*/gm, '').replace(/\*\*/g, '')}</p>
          <div className="ai-buttons">
            <button type="button" className="btn btn-primary btn-small" onClick={() => { on_use(written); set_written(undefined); set_idea('') }}><Icon name="check" size={16} />{t('ai.use')}</button>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => set_written(undefined)}>{t('ai.discard')}</button>
          </div>
        </div>
      )}
      <p className="ai-note">{t('ai.credit')}</p>
    </div>
  )
}
