import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useSearchParams } from 'react-router'
import { Lens, type LensItem } from '../components/home/Lens'
import { Icon } from '../components/Icon'
import { KatiPicks } from '../components/search/KatiPicks'
import { SearchResult } from '../components/search/SearchResult'
import { ErrorNotice } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { usePaged } from '../hooks/usePaged'
import { api, seed_key } from '../lib/api.client'
import type { Page, PostCard, Term } from '../lib/api.types'
import { useI18n } from '../lib/i18n'
import { smooth } from '../lib/transition'
import '../components/search/search.css'

const TYPING_DELAY_MS = 300

export function SearchPage() {
  const { t } = useI18n()
  const [params, set_params] = useSearchParams()
  const q = params.get('q') ?? ''
  const [text, set_text] = useState(q)
  const category_id = params.get('category_id') ?? undefined
  const tag_id = params.get('tag_id') ?? undefined
  const author_id = params.get('author_id') ?? undefined
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLOListElement>(null)

  const patch = (name: string, value: string | undefined) => set_params((current) => {
    const next = new URLSearchParams(current)
    if (value) next.set(name, value)
    else next.delete(name)
    return next
  }, { replace: true })

  // Typing updates the URL after a short pause, so Back restores the submitted search.
  useEffect(() => {
    if (text === q) return
    const timer = setTimeout(() => patch('q', text.trim() || undefined), TYPING_DELAY_MS)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, q])

  // "/" jumps to the box from anywhere on the page.
  useEffect(() => {
    const focus = (event: globalThis.KeyboardEvent) => {
      if (event.key !== '/' || (event.target as HTMLElement).closest('input, textarea, select')) return
      event.preventDefault()
      input.current?.focus()
    }
    window.addEventListener('keydown', focus)
    return () => window.removeEventListener('keydown', focus)
  }, [])

  const categories = useAsync((signal) => api.get<Page<Term>>('/public/terms', { kind: 'category', limit: 50 }, signal), [], seed_key('/public/terms', { kind: 'category', limit: 50 }))
  const feed = usePaged(
    (cursor, signal) => api.get<Page<PostCard>>('/public/posts', { q: q || undefined, category_id, tag_id, author_id, cursor }, signal),
    [q, category_id, tag_id, author_id],
    seed_key('/public/posts', { q: q || undefined, category_id, tag_id, author_id }),
    { keep_previous: true },
  )

  const lens_items = useMemo<LensItem[]>(
    () => [{ id: '', label: t('home.all') }, ...(categories.data?.items ?? []).map((term) => ({ id: term.id, label: term.name }))],
    [categories.data, t],
  )

  /** Arrow keys walk from the box through the results and back. */
  const walk = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && text) { set_text(''); input.current?.focus(); return }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const links = [...(list.current?.querySelectorAll<HTMLAnchorElement>('.result-link') ?? [])]
    if (links.length === 0) return
    event.preventDefault()
    const at = links.indexOf(document.activeElement as HTMLAnchorElement)
    const next = at + (event.key === 'ArrowDown' ? 1 : -1)
    if (next < 0) input.current?.focus()
    else links[Math.min(next, links.length - 1)]?.focus()
  }

  const chips = [tag_id && ('tag_id' as const), author_id && ('author_id' as const)].filter((name): name is 'tag_id' | 'author_id' => Boolean(name))
  // The box has its own clear button, so this is only for the filters under it.
  const filtered = Boolean(category_id || tag_id || author_id)
  const busy = feed.loading || text.trim() !== q

  return (
    <div className="search" onKeyDown={walk}>
      <h1>{t('search.title_a')} <span className="app-ink">{t('search.title_ink')}</span></h1>

      <div className="spot-card lg lg-strong">
      <form className="spot" role="search" onSubmit={(event) => { event.preventDefault(); patch('q', text.trim() || undefined) }}>
        <Icon name="search" size={24} className="icon spot-icon" />
        <label className="sr-only" htmlFor="q">{t('search.label')}</label>
        <input ref={input} id="q" type="search" autoComplete="off" autoFocus value={text} placeholder={t('search.placeholder')} onChange={(event) => set_text(event.target.value)} />
        {text ? (
          <button type="button" className="spot-clear" onClick={() => { set_text(''); input.current?.focus() }} aria-label={t('search.clear')}><Icon name="cross" size={16} /></button>
        ) : <kbd aria-hidden="true">/</kbd>}
        <span className="spot-progress" data-busy={busy ? '' : undefined} aria-hidden="true" />
      </form>

      <div className="search-filters">
        <Lens label={t('search.category')} items={lens_items} value={category_id ?? ''} on_change={(id) => smooth(() => patch('category_id', id || undefined))} />
        {chips.map((name) => (
          <button key={name} type="button" className="chip" onClick={() => patch(name, undefined)}>{t(name === 'tag_id' ? 'search.chip_tag' : 'search.chip_author')}<Icon name="cross" size={13} /></button>
        ))}
        {filtered && <button type="button" className="btn btn-ghost btn-small" onClick={() => set_params(q ? { q } : {}, { replace: true })}>{t('search.reset')}</button>}
      </div>
      </div>

      <div className="search-body">
      <div className="search-main">
      <p className="search-count muted" aria-live="polite">{busy ? t('search.searching') : t('search.count', { n: feed.items.length })}</p>
      {feed.error && <ErrorNotice error={feed.error} retry={feed.retry} />}

      {feed.items.length > 0 && (
        <ol ref={list} className="results lg" data-stale={busy ? '' : undefined}>
          {feed.items.map((post) => <SearchResult key={post.id} post={post} query={q} />)}
        </ol>
      )}
      {feed.items.length === 0 && feed.loading && <div className="results lg" aria-hidden="true">{[0, 1, 2].map((row) => <span key={row} className="skeleton result-ghost" />)}</div>}
      {feed.items.length === 0 && !busy && !feed.error && (
        <div className="search-empty lg lg-strong">
          <span className="search-empty-mark" aria-hidden="true"><Icon name="search" size={34} /></span>
          <h2>{t('search.empty_title')}</h2>
          <p className="muted">{t('search.empty_hint')}</p>
        </div>
      )}
      {feed.has_more && <p className="more"><button type="button" className="btn btn-ghost" onClick={feed.load_more} disabled={feed.loading}>{feed.loading ? t('action.loading') : t('action.load_more')}</button></p>}
      </div>
      <KatiPicks query={q} on_search={(term) => { set_text(term); patch('q', term); input.current?.focus() }} />
      </div>
    </div>
  )
}
