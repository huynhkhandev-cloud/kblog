import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../lib/api.client'
import type { Page } from '../lib/api.types'
import { cache_peek, cache_put, seed_drop, seed_peek } from '../lib/seed'

/**
 * Cursor paging: the first page loads on mount and on `deps` change, "Load more" appends and keeps what is shown.
 * With a `seed_key` the first page comes from the server render and is not fetched again.
 */
export function usePaged<T>(load: (cursor: string | undefined, signal: AbortSignal) => Promise<Page<T>>, deps: readonly unknown[], seed_key?: string, { keep_previous = false }: { keep_previous?: boolean } = {}) {
  const [initial] = useState(() => seed_peek<Page<T>>(seed_key))
  const [known] = useState(() => initial ?? cache_peek<Page<T>>(seed_key))
  const [items, set_items] = useState<T[]>(known?.items ?? [])
  const [cursor, set_cursor] = useState<string | null>(known?.next_cursor ?? null)
  const [loading, set_loading] = useState(known === undefined)
  const [error, set_error] = useState<ApiError>()
  const controller = useRef<AbortController>(undefined)
  const seeded = useRef(initial !== undefined)

  const run = useCallback((next: string | undefined) => {
    controller.current?.abort()
    const current = new AbortController()
    controller.current = current
    set_loading(true)
    set_error(undefined)
    load(next, current.signal).then(
      (page) => {
        if (!next) cache_put(seed_key, page)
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
    if (seeded.current) {
      seeded.current = false
      seed_drop(seed_key)
      cache_put(seed_key, initial)
      return
    }
    // A cached first page stays on screen while it is refetched.
    const cached = cache_peek<Page<T>>(seed_key)
    // With `keep_previous` the last results stay up until the new ones arrive, so typing does not blink.
    if (cached || !keep_previous) set_items(cached?.items ?? [])
    set_cursor(cached?.next_cursor ?? null)
    run(undefined)
    return () => controller.current?.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run])

  return {
    items, loading, error, has_more: cursor !== null,
    load_more: () => cursor && run(cursor),
    reload: () => run(undefined),
    retry: () => run(items.length > 0 ? (cursor ?? undefined) : undefined),
    append_local: (item: T) => set_items((existing) => [...existing, item]),
    prepend_local: (item: T) => set_items((existing) => [item, ...existing]),
    update: (change: (item: T) => T) => set_items((existing) => existing.map(change)),
    remove: (match: (item: T) => boolean) => set_items((existing) => existing.filter((item) => !match(item))),
  }
}
