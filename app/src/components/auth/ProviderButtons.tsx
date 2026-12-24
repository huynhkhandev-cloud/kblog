import type { ReactNode } from 'react'
import { useAsync } from '../../hooks/useAsync'
import { api } from '../../lib/api.client'
import { useI18n } from '../../lib/i18n'

type ProviderId = 'google' | 'facebook' | 'kauth'

/** Each provider's own mark, in its own colours. Brand assets are not ours to restyle. */
const PROVIDERS: readonly { id: ProviderId; name: string; mark: ReactNode }[] = [
  {
    id: 'google',
    name: 'Google',
    mark: (
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
        <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z" />
        <path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z" />
        <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
      </svg>
    ),
  },
  {
    id: 'facebook',
    name: 'Facebook',
    mark: (
      <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
        <path fill="#0866FF" d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z" />
      </svg>
    ),
  },
  {
    id: 'kauth',
    name: 'KAuth',
    mark: (
      <svg viewBox="0 0 64 64" width="20" height="20" fill="none" aria-hidden="true">
        <rect x="4" y="4" width="56" height="56" rx="14" fill="#09090b" />
        <rect x="5" y="5" width="54" height="54" rx="13" stroke="#ffffff" strokeOpacity="0.16" strokeWidth="1.5" />
        <path d="M23 19h5.6v11.6L39.2 19h6.8L34.4 31.4 46.8 45h-7L29.9 33.8 28.6 35.2V45H23V19z" fill="#ffffff" />
      </svg>
    ),
  },
]

/** Full-page links, not fetches: the server answers with a redirect to the provider. */
export function ProviderButtons({ next }: { next: string }) {
  const { t } = useI18n()
  const available = useAsync((signal) => api.get<{ providers: ProviderId[] }>('/public/auth/oidc', undefined, signal), [])
  const enabled = new Set(available.data?.providers)
  return (
    <div className="providers">
      <span className="providers-or">{t('auth.or')}</span>
      <div className="providers-row">
        {PROVIDERS.map(({ id, name, mark }) => {
          const ready = enabled.has(id)
          const label = ready ? t('auth.continue_with', { provider: name }) : t('auth.not_configured', { provider: name })
          return (
            <a key={id} className="provider" href={ready ? `/api/v1/public/auth/oidc/${id}?redirect_to=${encodeURIComponent(next)}` : undefined} aria-disabled={ready ? undefined : true} aria-label={label} title={label}>
              {mark}<span>{name}</span>
            </a>
          )
        })}
      </div>
    </div>
  )
}
