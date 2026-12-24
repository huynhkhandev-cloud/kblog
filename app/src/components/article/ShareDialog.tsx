import { useState, type Ref } from 'react'
import { api, ApiError } from '../../lib/api.client'
import { useI18n } from '../../lib/i18n'

interface ShareDialogProps {
  ref: Ref<HTMLDialogElement>
  post_id: string
  title: string
  on_done: (message: string) => void
}

export function ShareDialog({ ref, post_id, title, on_done }: ShareDialogProps) {
  const { t } = useI18n()
  const [note, set_note] = useState('')

  const send = async (dialog: HTMLDialogElement | null) => {
    try {
      await api.post(`/me/posts/${post_id}/share`, { note })
      set_note('')
      on_done(t('share.done'))
    } catch (error) {
      on_done(error instanceof ApiError ? error.message : t('dock.failed'))
    }
    dialog?.close()
  }

  return (
    <dialog ref={ref} className="share-dialog" aria-labelledby="share-title">
      <form className="stack" onSubmit={(event) => { event.preventDefault(); void send(event.currentTarget.closest('dialog')) }}>
        <h3 id="share-title">{t('share.title')}</h3>
        <textarea aria-label={t('share.note')} placeholder={t('share.note')} maxLength={500} value={note} onChange={(event) => set_note(event.target.value)} />
        <p className="share-preview">{title}</p>
        <p className="muted">{t('share.public')}</p>
        <div className="row">
          <button type="submit" className="btn btn-primary">{t('share.send')}</button>
          <button type="button" className="btn btn-ghost" onClick={(event) => event.currentTarget.closest('dialog')?.close()}>{t('action.cancel')}</button>
        </div>
      </form>
    </dialog>
  )
}
