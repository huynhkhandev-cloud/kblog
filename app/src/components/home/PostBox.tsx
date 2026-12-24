import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useAsync } from '../../hooks/useAsync'
import { api, ApiError, seed_key } from '../../lib/api.client'
import type { OwnPost, Page, Term } from '../../lib/api.types'
import { useI18n } from '../../lib/i18n'
import { spoken_name } from '../../lib/names'
import { Avatar } from '../article/Avatar'
import { Icon } from '../Icon'
import { ErrorNotice } from '../State'

const TITLE_MAX = 160
const DERIVED_TITLE_MAX = 80

/** A post needs a title; when none is typed, the first line of the story stands in. */
function title_of(title: string, body: string): string {
  const line = title.trim() || body.trim().split('\n')[0]!.replace(/^#+\s*/, '')
  return line.length > (title.trim() ? TITLE_MAX : DERIVED_TITLE_MAX) ? `${line.slice(0, DERIVED_TITLE_MAX - 1).trimEnd()}…` : line
}

/** A writer's quick way to publish from the home page. Covers and tags stay in the full editor. */
export function PostBox({ name, on_published }: { name: string; on_published: () => void }) {
  const { t } = useI18n()
  const [open, set_open] = useState(false)
  const [title, set_title] = useState('')
  const [body, set_body] = useState('')
  const [category, set_category] = useState('')
  const [sending, set_sending] = useState(false)
  const [error, set_error] = useState<ApiError>()
  const [done, set_done] = useState(false)
  // Kept after a failed publish, so trying again does not leave a second draft behind.
  const draft = useRef<OwnPost>(undefined)
  const categories = useAsync((signal) => api.get<Page<Term>>('/public/terms', { kind: 'category', limit: 50 }, signal), [], seed_key('/public/terms', { kind: 'category', limit: 50 }))
  const terms = categories.data?.items ?? []
  const category_id = category || (terms.find((term) => term.slug === 'general') ?? terms[0])?.id

  const publish = async (event: FormEvent) => {
    event.preventDefault()
    set_sending(true)
    set_error(undefined)
    try {
      // Single line breaks are kept as the writer typed them.
      const working = { title: title_of(title, body), markdown: body.replace(/([^\n])\n(?=[^\n])/g, '$1  \n'), category_id, tag_ids: [] }
      draft.current = draft.current
        ? await api.patch<OwnPost>(`/me/posts/${draft.current.id}`, { working, version: draft.current.version })
        : await api.post<OwnPost>('/me/posts', working)
      await api.post(`/me/posts/${draft.current.id}/publish`, { version: draft.current.version })
      draft.current = undefined
      set_title('')
      set_body('')
      set_open(false)
      set_done(true)
      on_published()
    } catch (failure) {
      set_error(failure instanceof ApiError ? failure : new ApiError(0, 'ERROR', t('dock.failed')))
    } finally {
      set_sending(false)
    }
  }

  return (
    <section className="postbox lg lg-strong" aria-label={t('menu.write')}>
      <div className="postbox-top">
        <Avatar name={name} />
        {!open && <button type="button" className="postbox-prompt" onClick={() => { set_open(true); set_done(false) }}>{t('postbox.prompt', { name: spoken_name(name).split(' ').at(-1)! })}</button>}
        {open && <strong>{spoken_name(name)}</strong>}
      </div>
      {open ? (
        <form className="postbox-form" onSubmit={(event) => void publish(event)}>
          <input aria-label={t('postbox.title')} placeholder={t('postbox.title')} value={title} maxLength={TITLE_MAX} onChange={(event) => set_title(event.target.value)} />
          <textarea aria-label={t('postbox.body')} placeholder={t('postbox.body')} value={body} required autoFocus onChange={(event) => set_body(event.target.value)} />
          {error && <ErrorNotice error={error} />}
          <div className="postbox-foot">
            <select aria-label={t('search.category')} value={category_id ?? ''} onChange={(event) => set_category(event.target.value)}>
              {terms.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}
            </select>
            <Link className="btn btn-ghost btn-small" to="/studio/new"><Icon name="pen" size={16} />{t('postbox.full')}</Link>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => set_open(false)}>{t('action.cancel')}</button>
            <button type="submit" className="btn btn-primary btn-small" disabled={sending || !body.trim() || !category_id}><Icon name="send" size={16} />{t(sending ? 'comments.sending' : 'postbox.publish')}</button>
          </div>
        </form>
      ) : done && <p className="notice ok" role="status">{t('postbox.done')}</p>}
    </section>
  )
}
