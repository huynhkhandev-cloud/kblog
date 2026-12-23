import { useEffect, useState } from 'react'

const KEY = 'kbog-theme'
type Theme = 'light' | 'dark'

const initial = (): Theme => {
  const saved = localStorage.getItem(KEY)
  if (saved === 'light' || saved === 'dark') return saved
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** `.dark` on <html>, remembered in localStorage and defaulting to the system preference. */
export function useTheme() {
  const [theme, set_theme] = useState<Theme>(initial)
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    localStorage.setItem(KEY, theme)
  }, [theme])
  return { theme, toggle: () => set_theme((current) => (current === 'dark' ? 'light' : 'dark')) }
}
