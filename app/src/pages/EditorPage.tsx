import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { CoverUploader } from '../components/editor/CoverUploader'
import '../components/editor/editor.css'
import { Icon } from '../components/Icon'
import { ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { api, ApiError } from '../lib/api.client'
import type { Copy, OwnPost, Page, Term } from '../lib/api.types'
import { useI18n } from '../lib/i18n'
import type { MessageKey } from '../lib/messages'

const AUTOSAVE_MS = 2000
const EMPTY: Copy = { title: '', markdown: '', tag_ids: [] }
const WORDS_PER_MINUTE = 220
const TOOLS = [
  { kind: 'heading', face: 'H' }, { kind: 'bold', face: 'B' }, { kind: 'italic', face: 'I' },
  { kind: 'link', face: <Icon name="link" size={17} /> }, { kind: 'list', face: '•' }, { kind: 'code', face: '</>' },
] as const

type SaveState = 'saved' | 'dirty' | 'saving' | 'failed' | 'conflict'

const wrap = (text: string, start: number, end: number, before: string, after = before) =>
  ({ text: text.slice(0, start) + before + text.slice(start, end) + after + text.slice(end), cursor: end + before.length + after.length })

export function EditorPage() {
  const { t } = useI18n()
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
  /** A draft created here is already on screen, so loading it again must not replace what has been typed since. */
  const created = useRef<string>(undefined)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const area = useRef<HTMLTextAreaElement>(null)
  /** Timers must call the newest save, whose closure holds the post created by an earlier save. */
  const latest_save = useRef<() => Promise<OwnPost | undefined>>(async () => undefined)

  useEffect(() => {
    if (loaded.data && loaded.data.id !== created.current) { set_post(loaded.data); set_copy({ ...EMPTY, ...loaded.data.working, tag_ids: loaded.data.working.tag_ids ?? [] }) }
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
        created.current = saved.id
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
      const api_error = failure instanceof ApiError ? failure : new ApiError(0, 'ERROR', t('editor.save_failed'))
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

  const title_missing = !copy.title.trim()
  const label: MessageKey = !post && title_missing ? 'editor.needs_title' : `editor.${status}`
  const toggle_tag = (tag_id: string) => edit({ tag_ids: copy.tag_ids.includes(tag_id) ? copy.tag_ids.filter((value) => value !== tag_id) : [...copy.tag_ids, tag_id] })
  const words = copy.markdown.trim() ? copy.markdown.trim().split(/\s+/).length : 0
  const checks: { label: MessageKey; done: boolean }[] = [
    { label: 'editor.check_title', done: !title_missing },
    { label: 'editor.check_body', done: words > 0 },
    { label: 'editor.check_category', done: !!copy.category_id },
  ]

  return (
    <div className="studio">
      <div className="studio-bar lg lg-strong">
        <Link className="studio-back" to="/studio"><Icon name="arrow" size={18} /><span>{t('nav.my_posts')}</span></Link>
        <span className="studio-state" data-state={!post && title_missing ? 'empty' : status} role="status" aria-live="polite">{t(label)}</span>
        <div className="studio-modes lg-track" role="group" aria-label={t('editor.mode')}>
          <button type="button" aria-pressed={preview === undefined} className={preview === undefined ? 'lg-thumb' : ''} onClick={() => set_preview(undefined)}>{t('editor.write')}</button>
          <button type="button" aria-pressed={preview !== undefined} className={preview !== undefined ? 'lg-thumb' : ''} onClick={() => void show_preview()}>{t('editor.preview')}</button>
        </div>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => void save()} disabled={status === 'saving' || title_missing}>{t('editor.save')}</button>
        <button type="button" className="btn btn-primary btn-small" onClick={() => void publish()} disabled={status === 'saving' || status === 'conflict' || title_missing}><Icon name="send" size={16} />{t(post?.status === 'published' ? 'editor.publish_changes' : 'postbox.publish')}</button>
      </div>

      {error && status !== 'conflict' && <ErrorNotice error={error} retry={() => void save()} />}
      {status === 'conflict' && (
        <div className="notice error" role="alert">
          <p>{t('editor.conflict_text')}</p>
          <button type="button" className="btn btn-ghost btn-small" onClick={() => void reload_latest()}>{t('editor.load_latest')}</button>
        </div>
      )}

      <div className="editor-grid">
        <section className="paper lg lg-strong" aria-label={t('editor.story')}>
          <CoverUploader cover_id={copy.cover_id} cover_alt={copy.cover_alt ?? ''} preview_url={cover_preview}
            on_change={(cover_id, url) => { set_cover_preview(url); edit(cover_id ? { cover_id } : { cover_id: undefined, cover_alt: undefined }) }}
            on_alt={(cover_alt) => edit({ cover_alt })} />
          <textarea className="paper-title" rows={1} aria-label={t('editor.title')} placeholder={t('editor.title')} value={copy.title} maxLength={160}
            onChange={(event) => edit({ title: event.target.value.replace(/\n/g, ' ') })} aria-invalid={error?.fields.some((f) => f.path.endsWith('title'))} />
          {preview === undefined ? (
            <>
              <div className="paper-tools" role="toolbar" aria-label={t('editor.formatting')}>
                {TOOLS.map(({ kind, face }) => <button key={kind} type="button" data-kind={kind} aria-label={t(`editor.tool_${kind}`)} title={t(`editor.tool_${kind}`)} onClick={() => toolbar(kind)}>{face}</button>)}
              </div>
              <textarea className="paper-body" ref={area} aria-label={t('editor.body')} placeholder={t('postbox.body')} value={copy.markdown} onChange={(event) => edit({ markdown: event.target.value })} />
            </>
          ) : (
            <div className="prose paper-preview" dangerouslySetInnerHTML={{ __html: preview }} />
          )}
          <footer className="paper-foot">
            <span>{t('editor.words', { n: words })}</span>
            {words > 0 && <span>{t('editor.minutes', { n: Math.max(1, Math.round(words / WORDS_PER_MINUTE)) })}</span>}
            <span>Markdown</span>
          </footer>
        </section>

        <aside className="studio-side">
          <fieldset className="side-card lg">
            <legend>{t('search.category')}</legend>
            <div className="chips">
              {categories.data?.items.map((term) => <button key={term.id} type="button" className="chip" aria-pressed={copy.category_id === term.id} onClick={() => edit({ category_id: copy.category_id === term.id ? undefined : term.id })}>{term.name}</button>)}
            </div>
          </fieldset>
          {!!tags.data?.items.length && (
            <fieldset className="side-card lg">
              <legend>{t('editor.tags')}</legend>
              <div className="chips">
                {tags.data.items.map((term) => <button key={term.id} type="button" className="chip" aria-pressed={copy.tag_ids.includes(term.id)} onClick={() => toggle_tag(term.id)}>#{term.name}</button>)}
              </div>
            </fieldset>
          )}
          <div className="side-card lg">
            <h2>{t('editor.ready')}</h2>
            <ul className="checks">
              {checks.map((check) => <li key={check.label} data-done={check.done || undefined}><span aria-hidden="true">{check.done && <Icon name="check" size={14} />}</span>{t(check.label)}</li>)}
            </ul>
            {post?.status === 'published' && post.slug && <Link to={`/posts/${post.slug}`}>{t('editor.view_live')}</Link>}
          </div>
        </aside>
      </div>
    </div>
  )
}
