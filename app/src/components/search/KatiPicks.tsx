import { Link } from 'react-router'
import { useAsync } from '../../hooks/useAsync'
import { api } from '../../lib/api.client'
import { useI18n } from '../../lib/i18n'
import { Icon } from '../Icon'

interface Suggestions {
  intro: string
  queries: string[]
  picks: { slug: string; title: string; reason: string }[]
}

const SETTLE_MS = 500

/** The site's AI writer, suggesting what to read and what to search for. Hidden when it has nothing to say. */
export function KatiPicks({ query, on_search }: { query: string; on_search: (term: string) => void }) {
  const { t, language } = useI18n()
  const answer = useAsync(async (signal) => {
    // Every answer costs a model call, so wait until the words and the saved language have settled.
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS))
    signal.throwIfAborted()
    return api.get<Suggestions>('/public/ai/suggestions', { q: query || undefined, lang: language }, signal)
  }, [query, language])
  const data = answer.data
  if (!answer.loading && (!data || (data.picks.length === 0 && data.queries.length === 0))) return null

  return (
    <aside className="kati lg lg-strong" aria-busy={answer.loading}>
      <header className="kati-head">
        <span className="kati-face" data-busy={answer.loading ? '' : undefined} aria-hidden="true">K</span>
        <span><strong>{t('kati.title')}</strong><small className="ai-badge">AI</small></span>
      </header>
      {answer.loading ? (
        <>
          <p className="muted" role="status">{t('kati.thinking')}</p>
          <span className="skeleton kati-ghost" /><span className="skeleton kati-ghost" />
        </>
      ) : data && (
        <>
          {data.intro && <p className="kati-intro">{data.intro}</p>}
          {data.picks.length > 0 && (
            <ol className="kati-picks">
              {data.picks.map((pick) => (
                <li key={pick.slug}>
                  <Link to={`/posts/${pick.slug}`}><strong>{pick.title}</strong><span>{pick.reason}</span></Link>
                </li>
              ))}
            </ol>
          )}
          {data.queries.length > 0 && (
            <div className="kati-terms">
              <span className="kati-label">{t('kati.try')}</span>
              {data.queries.map((term) => <button key={term} type="button" className="chip" onClick={() => on_search(term)}><Icon name="search" size={13} />{term}</button>)}
            </div>
          )}
        </>
      )}
    </aside>
  )
}
