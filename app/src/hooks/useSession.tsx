import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, ApiError } from '../lib/api.client'
import type { Profile } from '../lib/api.types'

interface Session {
  profile: Profile | null
  loading: boolean
  sign_in: (email: string, password: string) => Promise<Profile>
  sign_out: () => Promise<void>
  refresh: () => Promise<void>
}

const SessionContext = createContext<Session | null>(null)

/** Tells the other open tabs that this one signed in or out, so they reread the session instead of showing stale identity. */
const CHANNEL = 'kbog-session'
const announce = () => {
  if (typeof BroadcastChannel === 'undefined') return
  const channel = new BroadcastChannel(CHANNEL)
  channel.postMessage('changed')
  channel.close()
}

/** Reads the cookie session once on load. A 401 simply means "signed out". */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [profile, set_profile] = useState<Profile | null>(null)
  const [loading, set_loading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      set_profile(await api.get<Profile>('/me/profile'))
    } catch (error) {
      if (!(error instanceof ApiError) || (error.status !== 401 && error.status !== 403)) throw error
      set_profile(null)
    } finally {
      set_loading(false)
    }
  }, [])

  useEffect(() => {
    refresh().catch(() => set_loading(false))
  }, [refresh])

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    const channel = new BroadcastChannel(CHANNEL)
    channel.onmessage = () => { refresh().catch(() => undefined) }
    return () => channel.close()
  }, [refresh])

  const value = useMemo<Session>(() => ({
    profile, loading, refresh,
    sign_in: async (email, password) => {
      const result = await api.post<{ user: Profile }>('/public/auth/login', { email, password })
      set_profile(result.user)
      announce()
      return result.user
    },
    sign_out: async () => {
      await api.post('/public/auth/logout')
      set_profile(null)
      announce()
    },
  }), [profile, loading, refresh])

  return <SessionContext value={value}>{children}</SessionContext>
}

export function useSession(): Session {
  const session = useContext(SessionContext)
  if (!session) throw new Error('useSession needs a SessionProvider')
  return session
}

export const can_write = (profile: Profile | null): boolean => profile !== null && ['author', 'editor', 'admin'].includes(profile.role)
