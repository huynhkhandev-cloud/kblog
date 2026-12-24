import { useEffect, useSyncExternalStore } from 'react'
import { vi } from '../lib/messages'

export type Lang = 'en' | 'vi'
const KEY = 'kbog-lang'
const listeners = new Set<() => void>()
let current: Lang = (localStorage.getItem(KEY) as Lang | null) ?? (navigator.language.startsWith('vi') ? 'vi' : 'en')

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const set_lang = (next: Lang) => { current = next; localStorage.setItem(KEY, next); listeners.forEach((listener) => listener()) }

/** `t` looks the English text up and fills `{name}` slots; unknown text passes through unchanged. */
export function useI18n() {
  const lang = useSyncExternalStore(subscribe, () => current)
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  const t = (text: string, slots?: Record<string, string | number>) => {
    const found = lang === 'vi' ? vi[text] ?? text : text
    return slots ? found.replace(/\{(\w+)\}/g, (_, name: string) => String(slots[name] ?? '')) : found
  }
  return { lang, t, locale: lang === 'vi' ? 'vi-VN' : 'en-GB' }
}

export const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
