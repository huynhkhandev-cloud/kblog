import type { ReactNode } from 'react'
import type { ApiError } from '../lib/api.client'
import { Empty, ErrorNotice, Skeletons } from './State'

interface ListShellProps<T> {
  items: T[]
  loading: boolean
  error?: ApiError
  has_more: boolean
  load_more: () => void
  retry: () => void
  empty: string
  row: (item: T) => ReactNode
  key_of: (item: T) => string
}

/** A list with Load more; rows already loaded survive a failed page. */
export function ListShell<T>({ items, loading, error, has_more, load_more, retry, empty, row, key_of }: ListShellProps<T>) {
  if (items.length === 0 && loading) return <Skeletons count={1} />
  if (items.length === 0 && error) return <ErrorNotice error={error} retry={retry} />
  if (items.length === 0) return <Empty>{empty}</Empty>
  return (
    <div className="stack">
      <ul className="table-list" style={{ listStyle: 'none', padding: 0, margin: 0 }}>{items.map((item) => <li key={key_of(item)} className="table-row">{row(item)}</li>)}</ul>
      <p className="hint" aria-live="polite">{items.length} loaded</p>
      {error && <ErrorNotice error={error} retry={retry} />}
      {has_more && <button type="button" className="btn btn-ghost" onClick={load_more} disabled={loading}>{loading ? 'Loading…' : 'Load more'}</button>}
    </div>
  )
}

export function StatusTabs<T extends string>({ value, options, on_change, label }: { value: T; options: readonly T[]; on_change: (value: T) => void; label: string }) {
  return (
    <div className="row" role="group" aria-label={label}>
      {options.map((option) => <button key={option} type="button" className={option === value ? 'btn btn-primary btn-small' : 'btn btn-ghost btn-small'} aria-pressed={option === value} onClick={() => on_change(option)} style={{ textTransform: 'capitalize' }}>{option}</button>)}
    </div>
  )
}
