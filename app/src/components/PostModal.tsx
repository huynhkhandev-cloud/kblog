import type { ReactNode, Ref } from 'react'
import { useI18n } from '../lib/i18n'
import { Icon } from './Icon'
import './post-modal.css'

interface PostModalProps {
  ref: Ref<HTMLDialogElement>
  id: string
  title: string
  children: ReactNode
}

/** The centred window for writing and sharing: a titled bar, a close button and a scrolling body. */
export function PostModal({ ref, id, title, children }: PostModalProps) {
  const { t } = useI18n()
  return (
    <dialog ref={ref} className="post-modal" aria-labelledby={id} onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
      <header>
        <h2 id={id}>{title}</h2>
        <button type="button" className="modal-close" aria-label={t('action.cancel')} onClick={(event) => event.currentTarget.closest('dialog')?.close()}><Icon name="cross" /></button>
      </header>
      {children}
    </dialog>
  )
}
