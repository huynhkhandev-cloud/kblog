import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { en, vi, type MessageKey } from './messages'

export type Language = 'en' | 'vi'
export const LANGUAGES: readonly { code: Language; name: string; short: string; locale: string }[] = [
  { code: 'en', name: 'English', short: 'EN', locale: 'en-GB' },
  { code: 'vi', name: 'Tiếng Việt', short: 'VI', locale: 'vi-VN' },
]
const KEY = 'kbog-language'
const TABLES: Record<Language, Record<MessageKey, string>> = { en, vi }

interface I18n {
  language: Language
  set_language: (language: Language) => void
  t: (key: MessageKey, vars?: Record<string, string | number>) => string
  date: (iso: string) => string
}

const Context = createContext<I18n | undefined>(undefined)

const detect = (): Language => {
  const saved = localStorage.getItem(KEY)
  if (saved === 'en' || saved === 'vi') return saved
  return navigator.language.toLowerCase().startsWith('vi') ? 'vi' : 'en'
}

/** The first render is always English so the server's HTML and the browser's agree; the saved or browser language applies right after. */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, set] = useState<Language>('en')
  useEffect(() => { set(detect()) }, [])

  const set_language = useCallback((next: Language) => {
    localStorage.setItem(KEY, next)
    set(next)
  }, [])
  useEffect(() => { document.documentElement.lang = language }, [language])

  const value = useMemo<I18n>(() => {
    const table = TABLES[language]
    const locale = LANGUAGES.find((item) => item.code === language)?.locale ?? 'en-GB'
    return {
      language,
      set_language,
      t: (key, vars) => table[key].replace(/\{(\w+)\}/g, (_, name: string) => String(vars?.[name] ?? '')),
      // A fixed zone, so server and browser text match when hydrating.
      date: (iso) => new Date(iso).toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }),
    }
  }, [language, set_language])

  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useI18n(): I18n {
  const value = useContext(Context)
  if (!value) throw new Error('useI18n needs an I18nProvider')
  return value
}
