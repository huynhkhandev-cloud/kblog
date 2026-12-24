import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ApiError } from '../lib/api.client'
import { useI18n } from '../hooks/useI18n'

interface ReasonDialogProps {
  open: boolean
  title: string
  summary: ReactNode
  confirm_label: string
  danger?: boolean
  /** Filled in when the dialog opens; the staff member can edit it before confirming. */
  suggested_reason?: string
  on_confirm: (reason: string) => Promise<void>
  on_cancel: () => void
}

/** Every staff change is confirmed with a written reason; the reason lands in the audit log. */
export function ReasonDialog({ open, title, summary, confirm_label, danger, suggested_reason = '', on_confirm, on_cancel }: ReasonDialogProps) {
  const { t } = useI18n()
  const ref = useRef<HTMLDialogElement>(null)
  const [reason, set_reason] = useState('')
  const [busy, set_busy] = useState(false)
  const [error, set_error] = useState<string>()

  useEffect(() => {
    const node = ref.current
    if (!node) return
    if (open && !node.open) { set_reason(suggested_reason); set_error(undefined); node.showModal() }
    if (!open && node.open) node.close()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const submit = async () => {
    set_busy(true); set_error(undefined)
    try { await on_confirm(reason.trim()) } catch (failure) { set_error(failure instanceof ApiError ? t(failure.message) : t('Something went wrong.')) } finally { set_busy(false) }
  }

  return (
    <dialog ref={ref} aria-labelledby="reason-title" onClose={on_cancel}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); void submit() }}>
        <h3 id="reason-title">{title}</h3>
        <div className="muted">{summary}</div>
        <div className="field">
          <label htmlFor="reason">{t('Reason (kept in the audit history)')}</label>
          <textarea id="reason" style={{ minHeight: 90, fontFamily: 'inherit' }} value={reason} maxLength={500} onChange={(event) => set_reason(event.target.value)} required />
        </div>
        {error && <p className="field-error" role="alert">{error}</p>}
        <div className="row">
          <button type="submit" className={danger ? 'btn btn-danger' : 'btn btn-primary'} disabled={busy || reason.trim() === ''}>{busy ? t('Working…') : confirm_label}</button>
          <button type="button" className="btn btn-ghost" onClick={on_cancel}>{t('Cancel')}</button>
        </div>
      </form>
    </dialog>
  )
}
