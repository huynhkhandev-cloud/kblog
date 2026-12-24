import { useAsync } from '../../hooks/useAsync'
import { api } from '../../lib/api.client'
import { useI18n } from '../../lib/i18n'
import { PROVIDERS, type ProviderId } from './provider.marks'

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
