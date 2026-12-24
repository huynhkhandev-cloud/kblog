import type { ReactNode } from 'react'
import { ApiError } from '../lib/api.client'
import { useI18n } from '../lib/i18n'
import { Icon } from './Icon'

export function Skeletons({ count = 3 }: { count?: number }) {
  const { t } = useI18n()
  return (
    <div className="grid-cards" aria-busy="true" aria-label={t('common.loading')}>
      {Array.from({ length: count }, (_, index) => <div key={index} className="skeleton" />)}
    </div>
  )
}

/** Shows the message and, when the server gave one, the request id to quote to support. */
export function ErrorNotice({ error, retry }: { error: ApiError; retry?: () => void }) {
  const { t } = useI18n()
  // A rejected input will not succeed on a second try; only network and server failures are worth retrying.
  const retryable = error.status === 0 || error.status >= 500
  return (
    <div className="notice error" role="alert">
      <p style={{ margin: 0 }}>{error.message}</p>
      {error.fields.length > 0 && <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>{error.fields.map((field) => <li key={`${field.path}:${field.issue}`}>{field.issue}</li>)}</ul>}
      {error.request_id && <p className="hint" style={{ margin: '4px 0 0' }}>Request ID: {error.request_id}</p>}
      {retry && retryable && <p style={{ margin: '10px 0 0' }}><button type="button" className="btn btn-ghost btn-small" onClick={retry}><Icon name="refresh" size={16} />{t('action.try_again')}</button></p>}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="notice muted">{children}</div>
}

export function FieldError({ error, path }: { error?: ApiError; path: string }) {
  const issue = error?.fields.find((field) => field.path === path || field.path.endsWith(`.${path}`))
  return issue ? <span className="field-error" role="alert">{issue.issue}</span> : null
}
