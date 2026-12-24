import { useState, type Ref } from 'react'
import { ApiError, post_with_status } from '../../lib/api.client'
import { useI18n } from '../../lib/i18n'

interface ReportDialogProps {
  ref: Ref<HTMLDialogElement>
  post_id: string
  title: string
  on_done: (message: string) => void
}

const REASONS = ['spam', 'abuse', 'copyright', 'other'] as const

export function ReportDialog({ ref, post_id, title, on_done }: ReportDialogProps) {
  const { t } = useI18n()
  const [reason, set_reason] = useState<(typeof REASONS)[number]>('spam')
  const [detail, set_detail] = useState('')

  const send = async (dialog: HTMLDialogElement | null) => {
    try {
      const { status } = await post_with_status('/me/reports', { target_type: 'post', target_id: post_id, reason, ...(detail.trim() && { detail: detail.trim() }) })
      on_done(t(status === 201 ? 'report.sent' : 'report.duplicate'))
      dialog?.close()
    } catch (error) {
      on_done(error instanceof ApiError ? error.message : t('report.failed'))
    }
  }

  return (
    <dialog ref={ref} aria-labelledby="report-title">
      <form className="stack" onSubmit={(event) => { event.preventDefault(); void send(event.currentTarget.closest('dialog')) }}>
        <h3 id="report-title">{t('report.title', { title })}</h3>
        <div className="field">
          <label htmlFor="report-reason">{t('report.reason')}</label>
          <select id="report-reason" value={reason} onChange={(event) => set_reason(event.target.value as typeof reason)}>
            {REASONS.map((value) => <option key={value} value={value}>{t(`report.${value}`)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="report-detail">{t('report.detail')}</label>
          <textarea id="report-detail" style={{ minHeight: 90 }} maxLength={500} value={detail} onChange={(event) => set_detail(event.target.value)} />
        </div>
        <div className="row">
          <button type="submit" className="btn btn-primary">{t('report.send')}</button>
          <button type="button" className="btn btn-ghost" onClick={(event) => event.currentTarget.closest('dialog')?.close()}>{t('action.cancel')}</button>
        </div>
      </form>
    </dialog>
  )
}
