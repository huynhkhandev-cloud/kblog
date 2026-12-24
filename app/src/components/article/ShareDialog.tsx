import { useState, type Ref } from 'react'
import { useSession } from '../../hooks/useSession'
import { api, ApiError } from '../../lib/api.client'
import { useI18n } from '../../lib/i18n'
import { spoken_name } from '../../lib/names'
import { PostModal } from '../PostModal'
import { Avatar } from './Avatar'
import './article.css'

interface ShareDialogProps {
  ref: Ref<HTMLDialogElement>
  post_id: string
  title: string
  on_done: (message: string) => void
}

export function ShareDialog({ ref, post_id, title, on_done }: ShareDialogProps) {
  const { t } = useI18n()
  const { profile } = useSession()
  const [note, set_note] = useState('')
  const [sending, set_sending] = useState(false)
  const name = profile?.display_name ?? ''

  const send = async (dialog: HTMLDialogElement | null) => {
    set_sending(true)
    try {
      await api.post(`/me/posts/${post_id}/share`, { note })
      set_note('')
      on_done(t('share.done'))
    } catch (error) {
      on_done(error instanceof ApiError ? error.message : t('dock.failed'))
    }
    set_sending(false)
    dialog?.close()
  }

  return (
    <PostModal ref={ref} id={`share-${post_id}`} title={t('share.title')}>
      <form onSubmit={(event) => { event.preventDefault(); void send(event.currentTarget.closest('dialog')) }}>
        <div className="modal-who">
          <Avatar name={name} />
          <div>
            <strong>{spoken_name(name)}</strong>
            <span className="modal-pill">{t('share.audience')}</span>
          </div>
        </div>
        <textarea aria-label={t('share.note')} placeholder={t('share.note')} maxLength={500} value={note} onChange={(event) => set_note(event.target.value)} />
        <div className="modal-shared">
          <small>{t('share.preview')}</small>
          <strong>{title}</strong>
        </div>
        <button type="submit" className="btn btn-primary modal-submit" disabled={sending}>{t(sending ? 'comments.sending' : 'share.send')}</button>
      </form>
    </PostModal>
  )
}
