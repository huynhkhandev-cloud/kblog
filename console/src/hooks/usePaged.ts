import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../lib/api.client'
import type { Page } from '../lib/api.types'

/** Cursor paging: the first page loads on mount and on `deps` change, "Load more" appends and keeps what is already shown. */
export function usePaged<T>(load: (cursor: string | undefined, signal: AbortSignal) => Promise<Page<T>>, deps: readonly unknown[]) {
  const [items, set_items] = useState<T[]>([])
  const [cursor, set_cursor] = useState<string | null>(null)
  const [loading, set_loading] = useState(true)
  const [error, set_error] = useState<ApiError>()
  const controller = useRef<AbortController>(undefined)

  const run = useCallback((next: string | undefined) => {
    controller.current?.abort()
    const current = new AbortController()
    controller.current = current
    set_loading(true)
    set_error(undefined)
    load(next, current.signal).then(
      (page) => {
        set_items((existing) => (next ? [...existing, ...page.items] : page.items))
        set_cursor(page.next_cursor)
        set_loading(false)
      },
      (failure: unknown) => {
        if (current.signal.aborted) return
        set_error(failure instanceof ApiError ? failure : new ApiError(0, 'ERROR', 'Something went wrong.'))
        set_loading(false)
      },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  useEffect(() => {
    set_items([])
    set_cursor(null)
    run(undefined)
    return () => controller.current?.abort()
  }, [run])

  return {
    items, loading, error, has_more: cursor !== null,
    load_more: () => cursor && run(cursor),
    retry: () => run(items.length > 0 ? (cursor ?? undefined) : undefined),
    remove: (match: (item: T) => boolean) => set_items((existing) => existing.filter((item) => !match(item))),
  }
}
