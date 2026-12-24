import { useEffect, useMemo, useRef, useState, type FormEvent, type Ref } from 'react'
import { Link } from 'react-router'
import { useAsync } from '../../hooks/useAsync'
import { api, ApiError, seed_key } from '../../lib/api.client'
import type { OwnPost, Page, Term } from '../../lib/api.types'
import { useI18n } from '../../lib/i18n'
import { IMAGE_MAX_BYTES, IMAGE_TYPES, upload_image } from '../../lib/media.upload'
import { spoken_name } from '../../lib/names'
import { Avatar } from '../article/Avatar'
import { AiAssist } from '../editor/AiAssist'
import { Icon } from '../Icon'
import { PostModal } from '../PostModal'

const TITLE_MAX = 160
const DERIVED_TITLE_MAX = 80

/** A post needs a title; when none is typed, the first line of the story stands in. */
function title_of(title: string, body: string): string {
  const typed = title.trim()
  if (typed) return typed
  const line = body.trim().split('\n')[0]!.replace(/^#+\s*/, '')
  return line.length > DERIVED_TITLE_MAX ? `${line.slice(0, DERIVED_TITLE_MAX - 1).trimEnd()}…` : line
}

interface CreatePostDialogProps {
  ref: Ref<HTMLDialogElement>
  name: string
  photo?: File
  on_photo: (file: File | undefined) => void
  on_pick_photo: () => void
  on_published: () => void
}

export function CreatePostDialog({ ref, name, photo, on_photo, on_pick_photo, on_published }: CreatePostDialogProps) {
  const { t } = useI18n()
  const [title, set_title] = useState('')
  const [body, set_body] = useState('')
  const [category, set_category] = useState('')
  const [sending, set_sending] = useState(false)
  const [assist, set_assist] = useState(false)
  const [ai_assisted, set_ai_assisted] = useState(false)
  const [error, set_error] = useState('')
  // Kept after a failure, so trying again neither leaves a second draft nor uploads the photo twice.
  const draft = useRef<OwnPost>(undefined)
  const uploaded = useRef<{ file: File; id: string }>(undefined)
  const categories = useAsync((signal) => api.get<Page<Term>>('/public/terms', { kind: 'category', limit: 50 }, signal), [], seed_key('/public/terms', { kind: 'category', limit: 50 }))
  const terms = categories.data?.items ?? []
  const category_id = category || (terms.find((term) => term.slug === 'general') ?? terms[0])?.id

  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : undefined), [photo])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  const bad_photo = photo && (!(IMAGE_TYPES as readonly string[]).includes(photo.type) || photo.size > IMAGE_MAX_BYTES)

  const publish = async (event: FormEvent) => {
    event.preventDefault()
    const dialog = event.currentTarget.closest('dialog')
    set_sending(true)
    set_error('')
    try {
      if (photo && uploaded.current?.file !== photo) uploaded.current = { file: photo, id: await upload_image(photo) }
      const heading = title_of(title, body)
      // Single line breaks are kept as the writer typed them.
      const working = {
        title: heading, markdown: body.replace(/([^\n])\n(?=[^\n])/g, '$1  \n'), category_id, tag_ids: [],
        ...(ai_assisted && { ai_assisted: true }),
        ...(photo && { cover_id: uploaded.current!.id, cover_alt: heading.slice(0, TITLE_MAX) }),
      }
      draft.current = draft.current
        ? await api.patch<OwnPost>(`/me/posts/${draft.current.id}`, { working, version: draft.current.version })
        : await api.post<OwnPost>('/me/posts', working)
      await api.post(`/me/posts/${draft.current.id}/publish`, { version: draft.current.version })
      draft.current = undefined
      set_title('')
      set_body('')
      set_ai_assisted(false)
      set_assist(false)
      on_photo(undefined)
      dialog?.close()
      on_published()
    } catch (failure) {
      set_error(failure instanceof ApiError ? failure.message : t(photo ? 'postbox.photo_failed' : 'dock.failed'))
    } finally {
      set_sending(false)
    }
  }

  return (
    <PostModal ref={ref} id="create-title" title={t('postbox.create')}>
      <form onSubmit={(event) => void publish(event)}>
        <div className="modal-who">
          <Avatar name={name} />
          <div>
            <strong>{spoken_name(name)}</strong>
            <select className="modal-pill" aria-label={t('search.category')} value={category_id ?? ''} onChange={(event) => set_category(event.target.value)}>
              {terms.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}
            </select>
          </div>
        </div>
        <input className="modal-title" aria-label={t('postbox.title')} placeholder={t('postbox.title')} value={title} maxLength={TITLE_MAX} onChange={(event) => set_title(event.target.value)} />
        <textarea aria-label={t('postbox.body')} placeholder={t('postbox.prompt', { name: spoken_name(name).split(' ').at(-1)! })} value={body} required autoFocus onChange={(event) => set_body(event.target.value)} />
        {assist && <AiAssist current={body} format="post" on_use={(written) => { set_body(written.markdown); if (!title.trim()) set_title(written.title); set_ai_assisted(true); set_assist(false) }} />}
        {preview && (
          <figure className="create-photo">
            <img src={preview} alt="" />
            <button type="button" className="modal-close" aria-label={t('postbox.remove_photo')} onClick={() => on_photo(undefined)}><Icon name="cross" /></button>
          </figure>
        )}
        {bad_photo && <p className="notice error" role="alert">{t('postbox.photo_rules')}</p>}
        {error && <p className="notice error" role="alert">{error}</p>}
        <div className="create-add">
          <strong>{t('postbox.add')}</strong>
          <div>
            <button type="button" className="add-button spark" aria-label={t('ai.suggest')} title={t('ai.suggest')} aria-expanded={assist} onClick={() => set_assist((open) => !open)}>✦</button>
            <button type="button" className="add-button photo" aria-label={t('postbox.photo')} title={t('postbox.photo')} onClick={on_pick_photo}><Icon name="image" /></button>
            <Link className="add-button" aria-label={t('postbox.long')} title={t('postbox.long')} to="/studio/new"><Icon name="pen" /></Link>
          </div>
        </div>
        <button type="submit" className="btn btn-primary modal-submit" disabled={sending || !body.trim() || !category_id || bad_photo}>{t(sending ? 'comments.sending' : 'postbox.publish')}</button>
      </form>
    </PostModal>
  )
}
