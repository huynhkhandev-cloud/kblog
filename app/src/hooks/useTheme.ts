import { useEffect, useState } from 'react'

const KEY = 'kbog-theme'
type Theme = 'light' | 'dark'

const stored = (): Theme => {
  const saved = localStorage.getItem(KEY)
  if (saved === 'light' || saved === 'dark') return saved
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** `.dark` on <html>, remembered in localStorage. The first render is always "light" so server and browser agree. */
export function useTheme() {
  const [theme, set_theme] = useState<Theme>('light')
  const [ready, set_ready] = useState(false)
  useEffect(() => { set_theme(stored()); set_ready(true) }, [])
  useEffect(() => {
    if (!ready) return
    document.documentElement.classList.toggle('dark', theme === 'dark')
    localStorage.setItem(KEY, theme)
  }, [theme, ready])
  return { theme, set_theme, toggle: () => set_theme((current) => (current === 'dark' ? 'light' : 'dark')) }
}
