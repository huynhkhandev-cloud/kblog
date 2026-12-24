import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '../lib/api.client'

export interface AsyncState<T> {
  data: T | undefined
  error: ApiError | undefined
  loading: boolean
  reload: () => void
}

const REVALIDATE_MS = 30_000

/**
 * Runs `load` on mount and whenever `deps` change, aborting the superseded request.
 * With `revalidate`, a visible page also reloads when it regains focus and every 30 seconds.
 */
export function useAsync<T>(load: (signal: AbortSignal) => Promise<T>, deps: readonly unknown[], revalidate = false): AsyncState<T> {
  const [state, set_state] = useState<{ data?: T; error?: ApiError; loading: boolean }>({ loading: true })
  const [tick, set_tick] = useState(0)
  const reload = useCallback(() => set_tick((n) => n + 1), [])

  useEffect(() => {
    if (!revalidate) return
    const refresh = () => { if (document.visibilityState === 'visible') reload() }
    const timer = setInterval(refresh, REVALIDATE_MS)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); window.removeEventListener('focus', refresh) }
  }, [revalidate, reload])

  useEffect(() => {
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
