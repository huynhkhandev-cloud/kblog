import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { CoverUploader } from '../components/CoverUploader'
import { ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { api, ApiError } from '../lib/api.client'
import type { Copy, OwnPost, Page, Term } from '../lib/api.types'

const AUTOSAVE_MS = 2000
const EMPTY: Copy = { title: '', markdown: '', tag_ids: [] }

type SaveState = 'saved' | 'dirty' | 'saving' | 'failed' | 'conflict'

const wrap = (text: string, start: number, end: number, before: string, after = before) =>
  ({ text: text.slice(0, start) + before + text.slice(start, end) + after + text.slice(end), cursor: end + before.length + after.length })

export function EditorPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const existing = id !== undefined && id !== 'new'
  const loaded = useAsync((signal) => (existing ? api.get<OwnPost>(`/me/posts/${id}`, undefined, signal) : Promise.resolve(undefined)), [id])
  const categories = useAsync((signal) => api.get<Page<Term>>('/public/terms', { kind: 'category', status: 'active', limit: 50 }, signal), [])
  const tags = useAsync((signal) => api.get<Page<Term>>('/public/terms', { kind: 'tag', status: 'active', limit: 50 }, signal), [])

  const [copy, set_copy] = useState<Copy>(EMPTY)
  const [post, set_post] = useState<OwnPost>()
  const [status, set_status] = useState<SaveState>('saved')
  const [error, set_error] = useState<ApiError>()
  const [preview, set_preview] = useState<string>()
  const [cover_preview, set_cover_preview] = useState<string>()
  const changed = useRef<Partial<Copy>>({})
  const busy = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const area = useRef<HTMLTextAreaElement>(null)
  /** Timers must call the newest save, whose closure holds the post created by an earlier save. */
  const latest_save = useRef<() => Promise<OwnPost | undefined>>(async () => undefined)

  useEffect(() => {
    if (loaded.data) { set_post(loaded.data); set_copy({ ...EMPTY, ...loaded.data.working, tag_ids: loaded.data.working.tag_ids ?? [] }) }
  }, [loaded.data])

  const edit = (patch: Partial<Copy>) => {
    set_copy((current) => ({ ...current, ...patch }))
    changed.current = { ...changed.current, ...patch }
    set_status('dirty')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void latest_save.current(), AUTOSAVE_MS)
  }

  /** One request at a time, only changed fields, always with the last version the server acknowledged. */
  const save = useCallback(async (): Promise<OwnPost | undefined> => {
    if (busy.current) { timer.current = setTimeout(() => void latest_save.current(), 500); return undefined }
    const patch = changed.current
    if (Object.keys(patch).length === 0 && post) return post
    busy.current = true
    set_status('saving'); set_error(undefined)
    changed.current = {}
    try {
      let saved: OwnPost
      if (!post) {
        if (!copy.title.trim()) { changed.current = patch; set_status('dirty'); return undefined }
        saved = await api.post<OwnPost>('/me/posts', { ...copy, ...patch, title: (patch.title ?? copy.title).trim() })
        set_post(saved)
        navigate(`/studio/${saved.id}`, { replace: true })
      } else {
        const body = { ...patch, ...(patch.cover_id === null && { cover_alt: undefined }) }
        saved = await api.patch<OwnPost>(`/me/posts/${post.id}`, { working: body, version: post.version })
        set_post(saved)
      }
      set_status(Object.keys(changed.current).length ? 'dirty' : 'saved')
      return saved
    } catch (failure) {
      changed.current = { ...patch, ...changed.current }
      const api_error = failure instanceof ApiError ? failure : new ApiError(0, 'ERROR', 'Could not save.')
      set_error(api_error)
      set_status(api_error.code === 'version_conflict' ? 'conflict' : 'failed')
      return undefined
    } finally {
      busy.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post, copy, navigate])

  useEffect(() => { latest_save.current = save }, [save])
  useEffect(() => () => clearTimeout(timer.current), [])

  const reload_latest = async () => {
    if (!post) return
    const latest = await api.get<OwnPost>(`/me/posts/${post.id}`)
    changed.current = {}
    set_post(latest); set_copy({ ...EMPTY, ...latest.working }); set_status('saved'); set_error(undefined)
  }

  const publish = async () => {
    clearTimeout(timer.current)
    const saved = await save()
    const target = saved ?? post
    if (!target || Object.keys(changed.current).length > 0) return
    try {
      const published = await api.post<OwnPost>(`/me/posts/${target.id}/publish`, { version: target.version })
      set_post(published)
      if (published.slug) navigate(`/posts/${published.slug}`)
    } catch (failure) {
      set_error(failure instanceof ApiError ? failure : undefined)
    }
  }

  const toolbar = (kind: 'bold' | 'italic' | 'link' | 'list' | 'code' | 'heading') => {
    const node = area.current
    if (!node) return
    const { selectionStart: start, selectionEnd: end } = node
    const text = copy.markdown
    const out = kind === 'bold' ? wrap(text, start, end, '**')
      : kind === 'italic' ? wrap(text, start, end, '*')
      : kind === 'code' ? wrap(text, start, end, '\n```\n', '\n```\n')
      : kind === 'link' ? wrap(text, start, end, '[', '](https://)')
      : kind === 'heading' ? wrap(text, start, end, '## ', '')
      : wrap(text, start, end, '- ', '')
    edit({ markdown: out.text })
    requestAnimationFrame(() => { node.focus(); node.setSelectionRange(out.cursor, out.cursor) })
  }

  const show_preview = async () => {
    set_preview((await api.post<{ html: string }>('/me/preview', { markdown: copy.markdown })).html)
  }

  if (existing && loaded.loading && !post) return <Skeletons count={1} />
  if (loaded.error) return <ErrorNotice error={loaded.error} retry={loaded.reload} />

  const label = { saved: 'All changes saved', dirty: 'Unsaved changes…', saving: 'Saving…', failed: 'Not saved', conflict: 'Out of date' }[status]
  const toggle_tag = (tag_id: string) => edit({ tag_ids: copy.tag_ids.includes(tag_id) ? copy.tag_ids.filter((value) => value !== tag_id) : [...copy.tag_ids, tag_id] })

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <Link to="/studio">← My posts</Link>
        <span className="hint" role="status" aria-live="polite">{label}</span>
      </div>
      {error && status !== 'conflict' && <ErrorNotice error={error} retry={() => void save()} />}
      {status === 'conflict' && (
        <div className="notice error" role="alert">
          <p>This post changed somewhere else. Load the latest version to continue; your unsaved edits here will be replaced.</p>
          <button type="button" className="btn btn-ghost btn-small" onClick={() => void reload_latest()}>Load latest</button>
        </div>
      )}
      <div className="editor-grid">
        <div className="stack">
          <div className="field"><label htmlFor="title">Title</label><input id="title" value={copy.title} maxLength={160} onChange={(event) => edit({ title: event.target.value })} aria-invalid={error?.fields.some((f) => f.path.endsWith('title'))} /></div>
          <div className="toolbar" role="toolbar" aria-label="Formatting">
            {(['heading', 'bold', 'italic', 'link', 'list', 'code'] as const).map((kind) => <button key={kind} type="button" className="btn btn-ghost btn-small" onClick={() => toolbar(kind)}>{kind}</button>)}
          </div>
          <div className="field"><label htmlFor="markdown">Text (Markdown)</label><textarea id="markdown" ref={area} value={copy.markdown} onChange={(event) => edit({ markdown: event.target.value })} /></div>
          {preview !== undefined && <section className="panel lg"><h2>Preview</h2><div className="prose" dangerouslySetInnerHTML={{ __html: preview }} /></section>}
        </div>
        <aside className="stack">
          <div className="field">
            <label htmlFor="category">Category</label>
            <select id="category" value={copy.category_id ?? ''} onChange={(event) => edit({ category_id: event.target.value || undefined })}>
              <option value="">Choose…</option>
              {categories.data?.items.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}
            </select>
          </div>
          <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="hint">Tags</legend>
            <div className="row" style={{ gap: 6 }}>
              {tags.data?.items.map((term) => <button key={term.id} type="button" className={copy.tag_ids.includes(term.id) ? 'btn btn-primary btn-small' : 'btn btn-ghost btn-small'} aria-pressed={copy.tag_ids.includes(term.id)} onClick={() => toggle_tag(term.id)}>#{term.name}</button>)}
            </div>
          </fieldset>
          <CoverUploader cover_id={copy.cover_id} cover_alt={copy.cover_alt ?? ''} preview_url={cover_preview}
            on_change={(cover_id, url) => { set_cover_preview(url); edit(cover_id ? { cover_id } : { cover_id: undefined, cover_alt: undefined }) }}
            on_alt={(cover_alt) => edit({ cover_alt })} />
          <div className="row">
            <button type="button" className="btn btn-ghost" onClick={() => void save()} disabled={status === 'saving'}>Save</button>
            <button type="button" className="btn btn-ghost" onClick={() => void show_preview()} disabled={status === 'saving'}>Preview</button>
            <button type="button" className="btn btn-primary" onClick={() => void publish()} disabled={status === 'saving' || status === 'conflict' || !copy.title.trim()}>{post?.status === 'published' ? 'Publish changes' : 'Publish'}</button>
          </div>
          {post?.status === 'published' && post.slug && <Link to={`/posts/${post.slug}`}>View the live article</Link>}
        </aside>
      </div>
    </div>
  )
}
