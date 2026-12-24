import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { PostFeed } from '../components/PostFeed'
import { useAsync } from '../hooks/useAsync'
import { usePaged } from '../hooks/usePaged'
import { api, seed_key } from '../lib/api.client'
import type { Page, PostCard, Term } from '../lib/api.types'

const FILTERS = ['category_id', 'tag_id', 'author_id'] as const

export function SearchPage() {
  const [params, set_params] = useSearchParams()
  const q = params.get('q') ?? ''
  const [text, set_text] = useState(q)
  const category_id = params.get('category_id') ?? undefined
  const tag_id = params.get('tag_id') ?? undefined
  const author_id = params.get('author_id') ?? undefined

  // Typing updates the URL after 300 ms, so Back restores the submitted search.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (text === q) return
      set_params((current) => {
        const next = new URLSearchParams(current)
        if (text.trim()) next.set('q', text.trim())
        else next.delete('q')
        return next
      }, { replace: true })
    }, 300)
    return () => clearTimeout(timer)
  }, [text, q, set_params])

  const categories = useAsync((signal) => api.get<Page<Term>>('/public/terms', { kind: 'category', limit: 50 }, signal), [], seed_key('/public/terms', { kind: 'category', limit: 50 }))
  const feed = usePaged(
    (cursor, signal) => api.get<Page<PostCard>>('/public/posts', { q: q || undefined, category_id, tag_id, author_id, cursor }, signal),
    [q, category_id, tag_id, author_id],
    seed_key('/public/posts', { q: q || undefined, category_id, tag_id, author_id }),
  )

  const active = FILTERS.filter((name) => params.get(name))
  const clear = (name?: string) => set_params((current) => {
    const next = new URLSearchParams(current)
    for (const key of name ? [name] : FILTERS) next.delete(key)
    return next
  })

  return (
    <div className="stack">
      <h1>Search</h1>
      <form className="stack wide" role="search" onSubmit={(event) => event.preventDefault()}>
        <div className="row">
          <label className="sr-only" htmlFor="q">Search articles</label>
          <input id="q" className="search-input" style={{ flex: 1, minWidth: 220 }} type="search" value={text} placeholder="Search by words in the title or text" onChange={(event) => set_text(event.target.value)} />
          <label className="sr-only" htmlFor="category">Category</label>
          <select id="category" className="search-input" style={{ width: 'auto' }} value={category_id ?? ''} onChange={(event) => set_params((current) => {
            const next = new URLSearchParams(current)
            if (event.target.value) next.set('category_id', event.target.value)
            else next.delete('category_id')
            return next
          })}>
            <option value="">All categories</option>
            {categories.data?.items.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}
          </select>
        </div>
        {active.length > 0 && (
          <div className="row">
            {active.map((name) => <button key={name} type="button" className="chip" onClick={() => clear(name)}>{name.replace('_id', '')} ✕</button>)}
            <button type="button" className="btn btn-ghost btn-small" onClick={() => clear()}>Clear filters</button>
          </div>
        )}
      </form>
      <p className="muted" aria-live="polite">{feed.loading ? 'Searching…' : `${feed.items.length} result${feed.items.length === 1 ? '' : 's'} loaded`}</p>
      <PostFeed {...feed} empty="Nothing matches. Try other words or clear the filters." />
    </div>
  )
}
