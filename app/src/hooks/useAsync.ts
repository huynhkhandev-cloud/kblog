import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../lib/api.client'
import { seed_drop, seed_peek } from '../lib/seed'

export interface AsyncState<T> {
  data: T | undefined
  error: ApiError | undefined
  loading: boolean
  reload: () => void
}

/**
 * Runs `load` on mount and whenever `deps` change, aborting the superseded request.
 * With a `seed_key` the first render already holds the server's data and the first fetch is skipped.
 */
export function useAsync<T>(load: (signal: AbortSignal) => Promise<T>, deps: readonly unknown[], seed_key?: string): AsyncState<T> {
  const [initial] = useState(() => seed_peek<T>(seed_key))
  const [state, set_state] = useState<{ data?: T; error?: ApiError; loading: boolean }>(initial === undefined ? { loading: true } : { data: initial, loading: false })
  const [tick, set_tick] = useState(0)
  const seeded = useRef(initial !== undefined)
  const reload = useCallback(() => set_tick((n) => n + 1), [])

  useEffect(() => {
    if (seeded.current) {
      seeded.current = false
      seed_drop(seed_key)
      return
    }
    const controller = new AbortController()
    set_state((current) => ({ data: current.data, loading: true }))
    load(controller.signal).then(
      (data) => set_state({ data, loading: false }),
      (error: unknown) => {
        if (controller.signal.aborted) return
        set_state({ error: error instanceof ApiError ? error : new ApiError(0, 'ERROR', 'Something went wrong.'), loading: false })
      },
    )
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])

  return { data: state.data, error: state.error, loading: state.loading, reload }
}
