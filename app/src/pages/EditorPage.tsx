import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Avatar } from '../components/article/Avatar'
import '../components/article/article.css'
import { CoAuthor } from '../components/CoAuthor'
import { AiAssist, type Written } from '../components/editor/AiAssist'
import { CoverUploader } from '../components/editor/CoverUploader'
import { RichEditor, type RichEditorHandle } from '../components/editor/RichEditor'
import { PostModal } from '../components/PostModal'
import '../components/editor/editor.css'
import { Icon } from '../components/Icon'
import { ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { useSession } from '../hooks/useSession'
import { api, ApiError } from '../lib/api.client'
import type { Copy, OwnPost, Page, Term } from '../lib/api.types'
import { useI18n } from '../lib/i18n'
import type { MessageKey } from '../lib/messages'
import { spoken_name } from '../lib/names'

const AUTOSAVE_MS = 2000
const EMPTY: Copy = { title: '', markdown: '', tag_ids: [] }
const EMOJI = ['😀', '😂', '🥹', '😍', '🤔', '😮', '😢', '😡', '👍', '👏', '🙏', '💪', '🔥', '🎉', '💡', '🚀', '❤️', '☕']
const CO_AUTHOR = 'Kati'

type SaveState = 'saved' | 'dirty' | 'saving' | 'failed' | 'conflict'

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
  const writing = useRef<RichEditorHandle>(null)
  const cover_input = useRef<HTMLInputElement>(null)
  const full_preview = useRef<HTMLDialogElement>(null)
  const [panel, set_panel] = useState<'ai' | 'emoji'>()
  const [tag_query, set_tag_query] = useState('')
  const { profile } = useSession()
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

  const show_preview = async () => {
    set_preview((await api.post<{ html: string }>('/me/preview', { markdown: copy.markdown })).html)
    full_preview.current?.showModal()
  }

  const take = (written: Written) => {
    edit({ markdown: written.markdown, ai_assisted: true, ...(!copy.title.trim() && { title: written.title }) })
    set_panel(undefined)
  }

  if (existing && loaded.loading && !post) return <Skeletons count={1} />
  if (loaded.error) return <ErrorNotice error={loaded.error} retry={loaded.reload} />

  const title_missing = !copy.title.trim()
  const label: MessageKey = !post && title_missing ? 'editor.needs_title' : `editor.${status}`
  const toggle_tag = (tag_id: string) => edit({ tag_ids: copy.tag_ids.includes(tag_id) ? copy.tag_ids.filter((value) => value !== tag_id) : [...copy.tag_ids, tag_id] })
  const words = copy.markdown.trim() ? copy.markdown.trim().split(/\s+/).length : 0
  const name = profile?.display_name ?? ''
  const excerpt = copy.markdown.replace(/^\s*([-+]|\d+\.)\s+/gm, '').replace(/[#>*_`\\]|\[|\]\([^)]*\)/g, '').trim()
  const picture = copy.cover_id ? cover_preview : undefined
  const needle = tag_query.trim().toLowerCase()
  const shown_tags = (tags.data?.items ?? []).filter((term) => copy.tag_ids.includes(term.id) || term.name.toLowerCase().includes(needle))
  const co_author = copy.ai_assisted ? { display_name: CO_AUTHOR, is_ai: true as const } : undefined

  return (
    <div className="studio">
      <header className="studio-head">
        <Link className="studio-back lg lg-strong" to="/studio" aria-label={t('nav.my_posts')} title={t('nav.my_posts')}><Icon name="arrow" size={20} /></Link>
        <div className="studio-heading">
          <h1>{t(existing ? 'editor.edit' : 'editor.create')}</h1>
          <p>{t('editor.subtitle')}</p>
          <span className="studio-state" data-state={!post && title_missing ? 'empty' : status} role="status" aria-live="polite">{t(label)}</span>
        </div>
        <div className="studio-actions">
          <button type="button" className="btn btn-ghost" onClick={() => void show_preview()} disabled={!copy.markdown.trim()}><Icon name="eye" size={18} />{t('editor.preview')}</button>
          <button type="button" className="btn btn-ghost" onClick={() => void save()} disabled={status === 'saving' || title_missing}><Icon name="bookmark" size={18} />{t('editor.save_draft')}</button>
          <button type="button" className="btn btn-primary" onClick={() => void publish()} disabled={status === 'saving' || status === 'conflict' || title_missing}><Icon name="send" size={18} />{t(post?.status === 'published' ? 'editor.publish_changes' : 'postbox.publish')}</button>
        </div>
      </header>

      {error && status !== 'conflict' && <ErrorNotice error={error} retry={() => void save()} />}
      {status === 'conflict' && (
        <div className="notice error" role="alert">
          <p>{t('editor.conflict_text')}</p>
          <button type="button" className="btn btn-ghost btn-small" onClick={() => void reload_latest()}>{t('editor.load_latest')}</button>
        </div>
      )}

      <div className="editor-grid">
        <div className="studio-main">
          <CoverUploader input_ref={cover_input} cover_id={copy.cover_id} cover_alt={copy.cover_alt ?? ''} preview_url={cover_preview}
            on_change={(cover_id, url) => { set_cover_preview(url); edit(cover_id ? { cover_id, cover_alt: copy.cover_alt ?? (copy.title.trim() || t('editor.add_cover')) } : { cover_id: undefined, cover_alt: undefined }) }}
            on_alt={(cover_alt) => edit({ cover_alt })} />

          <section className="paper lg lg-strong" aria-label={t('editor.body')}>
            <div className="paper-who">
              <Avatar name={name} />
              <strong>{spoken_name(name)}</strong>
              <span className="paper-public">{t('editor.public')}</span>
              <CoAuthor post={{ co_author }} />
            </div>
            <textarea className="paper-title" rows={1} aria-label={t('editor.title')} placeholder={t('editor.title_hint')} value={copy.title} maxLength={160}
              onChange={(event) => edit({ title: event.target.value.replace(/\n/g, ' ') })} aria-invalid={error?.fields.some((f) => f.path.endsWith('title'))} />
            <RichEditor ref={writing} value={copy.markdown} on_change={(markdown) => edit({ markdown })} count={t('editor.words', { n: words })}
              actions={<>
                <button type="button" className="add-chip ai" aria-expanded={panel === 'ai'} onClick={() => set_panel(panel === 'ai' ? undefined : 'ai')}><span aria-hidden="true">✦</span>{t('ai.suggest')}</button>
                <button type="button" className="add-chip" onClick={() => cover_input.current?.click()}><Icon name="image" size={18} />{t('editor.add_cover')}</button>
                <button type="button" className="add-chip" aria-expanded={panel === 'emoji'} onMouseDown={(event) => event.preventDefault()} onClick={() => set_panel(panel === 'emoji' ? undefined : 'emoji')}><span aria-hidden="true">☺</span>{t('editor.emoji')}</button>
              </>} />
            {panel === 'emoji' && (
              <div className="emoji-grid">
                {EMOJI.map((face) => <button key={face} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => writing.current?.insert(face)}>{face}</button>)}
              </div>
            )}
            {panel === 'ai' && <AiAssist current={copy.markdown} format="article" on_use={take} />}
          </section>
        </div>

        <aside className="studio-side">
          <section className="side-card lg lg-strong" aria-label={t('editor.preview')}>
            <h2><Icon name="eye" size={18} />{t('editor.preview')}</h2>
            <div className="mini">
              <div className="mini-head"><Avatar name={name} /><div><strong>{spoken_name(name)}</strong><small>{t('editor.just_now')} · {t('editor.public')}</small></div></div>
              <div className="mini-cover">{picture ? <img src={picture} alt="" /> : <Icon name="image" size={40} />}</div>
              <strong className="mini-title">{copy.title.trim() || t('editor.title_hint')}</strong>
              <p>{excerpt || t('editor.placeholder')}</p>
              <div className="mini-actions" aria-hidden="true"><span><Icon name="thumb" size={16} />{t('react.like')}</span><span><Icon name="comment" size={16} />{t('dock.comment')}</span><span><Icon name="share" size={16} />{t('comments.share')}</span></div>
            </div>
          </section>

          <section className="side-card lg" aria-label={t('editor.settings')}>
            <h2>{t('editor.settings')}</h2>
            <h3>{t('search.category')}</h3>
            <div className="chips">
              {categories.data?.items.map((term) => <button key={term.id} type="button" className="chip" aria-pressed={copy.category_id === term.id} onClick={() => edit({ category_id: copy.category_id === term.id ? undefined : term.id })}>{term.name}</button>)}
            </div>
            {!!tags.data?.items.length && (
              <>
                <h3>{t('editor.tags')}</h3>
                <input className="tag-find" aria-label={t('editor.add_tag')} placeholder={t('editor.add_tag')} value={tag_query} onChange={(event) => set_tag_query(event.target.value)} />
                <div className="chips">
                  {shown_tags.map((term) => <button key={term.id} type="button" className="chip" aria-pressed={copy.tag_ids.includes(term.id)} onClick={() => toggle_tag(term.id)}>#{term.name}</button>)}
                </div>
              </>
            )}
            <h3>{t('editor.audience')}</h3>
            <p className="audience">{t('editor.public')}</p>
            {post?.status === 'published' && post.slug && <Link to={`/posts/${post.slug}`}>{t('editor.view_live')}</Link>}
            <p className="tip">{t('editor.tip')}</p>
          </section>
        </aside>
      </div>

      <PostModal ref={full_preview} id="full-preview" title={t('editor.preview')}>
        <article className="full-preview">
          <h1>{copy.title}</h1>
          {picture && <img src={picture} alt="" />}
          <div className="prose" dangerouslySetInnerHTML={{ __html: preview ?? '' }} />
        </article>
      </PostModal>
    </div>
  )
}
