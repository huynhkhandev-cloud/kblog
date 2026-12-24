import { useState, type FormEvent } from 'react'
import { useI18n } from '../../lib/i18n'
import { Icon } from '../Icon'

const BODY_MAX = 2000

interface ComposerProps {
  label: string
  placeholder: string
  /** Text already in the box, such as the name being answered. */
  initial?: string
  focus?: boolean
  /** Resolves to true when the comment was accepted, which empties the box. */
  on_send: (body: string) => Promise<boolean>
}

export function Composer({ label, placeholder, initial = '', focus, on_send }: ComposerProps) {
  const { t } = useI18n()
  const [body, set_body] = useState(initial)
  const [sending, set_sending] = useState(false)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    set_sending(true)
    if (await on_send(body)) set_body('')
    set_sending(false)
  }
  return (
    <form className="composer lg lg-strong" onSubmit={(event) => void submit(event)}>
      <textarea
        aria-label={label} placeholder={placeholder} value={body} maxLength={BODY_MAX} required autoFocus={focus}
        onChange={(event) => set_body(event.target.value)} onFocus={(event) => event.target.setSelectionRange(body.length, body.length)}
      />
      <div className="composer-foot">
        <span className="muted">{body.length}/{BODY_MAX}</span>
        <button type="submit" className="btn btn-primary btn-small" disabled={sending || body.trim() === ''}><Icon name="send" size={16} />{t(sending ? 'comments.sending' : 'comments.send')}</button>
      </div>
    </form>
  )
}
