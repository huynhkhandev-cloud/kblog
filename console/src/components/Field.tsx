import type { InputHTMLAttributes } from 'react'
import type { ApiError } from '../lib/api.client'
import { FieldError } from './State'

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  name: string
  error?: ApiError
  hint?: string
}

export function Field({ label, name, error, hint, ...rest }: FieldProps) {
  const invalid = error?.fields.some((field) => field.path === name || field.path.endsWith(`.${name}`)) ?? false
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <input id={name} name={name} aria-invalid={invalid} aria-describedby={hint ? `${name}-hint` : undefined} {...rest} />
      {hint && <span id={`${name}-hint`} className="hint">{hint}</span>}
      <FieldError error={error} path={name} />
    </div>
  )
}
