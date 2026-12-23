import { Navigate, Outlet, useLocation } from 'react-router'
import { can_write, useSession } from '../hooks/useSession'
import { Skeletons } from './State'

/** Sends visitors to sign in and brings them back to the local route afterwards. */
export function RequireAuth({ writer = false }: { writer?: boolean }) {
  const { profile, loading } = useSession()
  const location = useLocation()
  if (loading) return <Skeletons count={1} />
  if (!profile) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />
  if (writer && !can_write(profile)) return <Navigate to="/account" replace />
  return <Outlet />
}

/** Accepts only same-site paths, so a crafted link cannot send someone elsewhere after sign-in. */
export function safe_next(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\') ? value : '/'
}
