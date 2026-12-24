import { useEffect, useSyncExternalStore } from 'react'

const KEY = 'kbog-theme'
type Theme = 'light' | 'dark'

const stored = (): Theme => {
  const saved = localStorage.getItem(KEY)
  if (saved === 'light' || saved === 'dark') return saved
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

// One value for the whole app, so the header switch and the settings page never disagree.
let current: Theme | undefined
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
const apply = (next: Theme) => {
  current = next
  document.documentElement.classList.toggle('dark', next === 'dark')
  localStorage.setItem(KEY, next)
  listeners.forEach((listener) => listener())
}

/** `.dark` on <html>, remembered in localStorage. The server render is always "light" so server and browser agree. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, () => current ?? 'light', () => 'light' as Theme)
  useEffect(() => { if (current === undefined) apply(stored()) }, [])
  return { theme, set_theme: apply, toggle: () => apply(current === 'dark' ? 'light' : 'dark') }
}
