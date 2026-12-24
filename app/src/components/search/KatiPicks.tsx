import { useState } from 'react'
import { Link } from 'react-router'
import { useAsync } from '../../hooks/useAsync'
import { api, seed_key } from '../../lib/api.client'
import { useI18n } from '../../lib/i18n'
import { Icon } from '../Icon'
import './search.css'

interface Suggestions {
  intro: string
  queries: string[]
  picks: { slug: string; title: string; reason: string }[]
}

const MIN_QUESTION = 3

/**
 * The site's AI writer, suggesting what to read. The general picks are ready on the server and show at once;
 * a question about the typed words goes to the model only when the reader asks, because it takes seconds.
 */
export function KatiPicks({ query, on_search }: { query: string; on_search: (term: string) => void }) {
  const { t, language } = useI18n()
  const [asked, set_asked] = useState('')
  // Typing something else goes back to the general picks.
  const question = asked === query ? asked : ''
  const params = { q: question || undefined, lang: language }
  const answer = useAsync((signal) => api.get<Suggestions>('/public/ai/suggestions', params, signal), [question, language], seed_key('/public/ai/suggestions', params))
  const data = answer.data
  if (!answer.loading && (!data || (data.picks.length === 0 && data.queries.length === 0))) return null

  return (
    <aside className="kati lg lg-strong" aria-busy={answer.loading}>
      <header className="kati-head">
        <span className="kati-face" data-busy={answer.loading ? '' : undefined} aria-hidden="true">K</span>
        <span><strong>{t('kati.title')}</strong><small className="ai-badge">AI</small></span>
      </header>
      {query.length >= MIN_QUESTION && query !== asked && (
        <button type="button" className="btn btn-ghost btn-small kati-ask" onClick={() => set_asked(query)}>{t('kati.ask', { q: query })}</button>
      )}
      {answer.loading && !data ? (
        <>
          <p className="muted" role="status">{t('kati.thinking')}</p>
          <span className="skeleton kati-ghost" /><span className="skeleton kati-ghost" />
        </>
      ) : data && (
        <>
          {/* The general intro was written for an empty box, so it is left out once words are typed. */}
          {data.intro && (question || !query) && <p className="kati-intro">{data.intro}</p>}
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
