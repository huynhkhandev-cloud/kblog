import { useId, useState, type InputHTMLAttributes } from 'react'
import type { ApiError } from '../../lib/api.client'
import { useI18n } from '../../lib/i18n'
import { Icon, type IconName } from '../Icon'
import { FieldError } from '../State'

interface AuthFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  name: string
  icon: IconName
  value: string
  error?: ApiError
  hint?: string
  /** Shows the four strength bars under a new password. */
  meter?: boolean
}

const MIN_PASSWORD = 12

/** 0 while too short, then one step per extra kind of character or extra length. */
function strength_of(password: string): number {
  if (password.length < MIN_PASSWORD) return 0
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((kind) => kind.test(password)).length
  return Math.min(4, kinds + (password.length >= 16 ? 1 : 0))
}

/** A glass row with an icon, a floating label and, for passwords, a reveal button. */
export function AuthField({ label, name, icon, error, hint, meter, type, ...rest }: AuthFieldProps) {
  const { t } = useI18n()
  const id = useId()
  const [revealed, set_revealed] = useState(false)
  const invalid = error?.fields.some((field) => field.path === name || field.path.endsWith(`.${name}`)) ?? false
  const secret = type === 'password'
  const strength = meter ? strength_of(rest.value) : 0

  return (
    <div className="auth-field">
      <div className={`auth-row${invalid ? ' has-error' : ''}`}>
        <Icon name={icon} className="icon auth-icon" />
        <span className="auth-box">
          <input id={id} name={name} type={secret && revealed ? 'text' : type} placeholder=" " aria-invalid={invalid} aria-describedby={hint ? `${id}-hint` : undefined} {...rest} />
          <label htmlFor={id}>{label}</label>
        </span>
        {secret && (
          <button type="button" className="auth-reveal" onClick={() => set_revealed((shown) => !shown)} aria-label={revealed ? t('auth.hide_password') : t('auth.show_password')} aria-pressed={revealed}>
            <Icon name={revealed ? 'eyeoff' : 'eye'} />
          </button>
        )}
      </div>
      {meter && (
        <div className="auth-meter" data-level={strength}>
          <span /><span /><span /><span />
          <small aria-live="polite">{rest.value ? t(`auth.strength_${strength as 0 | 1 | 2 | 3 | 4}`) : ''}</small>
        </div>
      )}
      {hint && <span id={`${id}-hint`} className="hint">{hint}</span>}
      <FieldError error={error} path={name} />
    </div>
  )
}
