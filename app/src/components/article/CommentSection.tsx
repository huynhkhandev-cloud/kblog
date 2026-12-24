import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { usePaged } from '../../hooks/usePaged'
import { useSession } from '../../hooks/useSession'
import { api, ApiError } from '../../lib/api.client'
import type { Comment, Page, ReactionKind } from '../../lib/api.types'
import { useI18n } from '../../lib/i18n'
import { spoken_name } from '../../lib/names'
import { Icon } from '../Icon'
import { ErrorNotice } from '../State'
import { CommentItem } from './CommentItem'
import { Composer } from './Composer'

const AI_ANSWER_CHECKS_MS = [20_000, 45_000, 75_000]

/** `embedded` is the form used inside a feed card: no heading or page anchors, since there are several. */
export function CommentSection({ post_id, embedded = false }: { post_id: string; embedded?: boolean }) {
  const { t } = useI18n()
  const { profile } = useSession()
  const location = useLocation()
  const navigate = useNavigate()
  const comments = usePaged((cursor, signal) => api.get<Page<Comment>>(`/public/posts/${post_id}/comments`, { cursor }, signal), [post_id])
  const [mine, set_mine] = useState<Record<string, ReactionKind>>()
  const [replying, set_replying] = useState<{ thread: string; to: string }>()
  const [error, set_error] = useState<ApiError>()
  const [note, set_note] = useState('')
  const [sent_at, set_sent_at] = useState(0)

  useEffect(() => {
    if (!profile) return
    const controller = new AbortController()
    api.get<Record<string, ReactionKind>>(`/me/posts/${post_id}/reactions`, undefined, controller.signal).then(set_mine, () => undefined)
    return () => controller.abort()
  }, [profile, post_id])

  // The AI answers within half a minute or so: look again a few times after writing, without a reload.
  useEffect(() => {
    if (!sent_at) return
    const timers = AI_ANSWER_CHECKS_MS.map((delay) => setTimeout(() => {
      api.get<Page<Comment>>(`/public/posts/${post_id}/comments`).then((page) => {
        const fresh = new Map(page.items.map((item) => [item.id, item]))
        comments.update((item) => fresh.get(item.id) ?? item)
      }, () => undefined)
    }, delay))
    return () => timers.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sent_at, post_id])

  // A shared link to one comment scrolls to it once the list is there.
  useEffect(() => {
    if (location.hash.startsWith('#c-')) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'center' })
  }, [location.hash, comments.loading])

  const sign_in = () => navigate(`/login?next=${encodeURIComponent(location.pathname)}`)
  const failed = (failure: unknown) => set_error(failure instanceof ApiError ? failure : undefined)

  const send = async (body: string, thread?: string): Promise<boolean> => {
    set_error(undefined)
    set_note('')
    try {
      const created = await api.post<Comment>(`/me/posts/${post_id}/comments`, { body, ...(thread && { parent_id: thread }) })
      if (created.status === 'pending') set_note(t('comments.pending'))
      else if (thread) comments.update((item) => (item.id === thread ? { ...item, replies: [...(item.replies ?? []), created] } : item))
      else comments.prepend_local({ ...created, replies: [] })
      set_replying(undefined)
      set_sent_at(Date.now())
      return true
    } catch (failure) {
      failed(failure)
      return false
    }
  }

  const react = async (comment: Comment, kind: ReactionKind | undefined) => {
    if (!profile) return sign_in()
    const before = mine?.[comment.id]
    if (kind === before) return
    try {
      if (kind) await api.put(`/me/comments/${comment.id}/reaction`, { kind })
      else await api.delete(`/me/comments/${comment.id}/reaction`)
    } catch (failure) {
      return failed(failure)
    }
    set_mine((current) => {
      const next = { ...current }
      if (kind) next[comment.id] = kind
      else delete next[comment.id]
      return next
    })
    // Move the count from the old face to the new one.
    const recount = (target: Comment): Comment => {
      if (target.id !== comment.id) return target
      const reactions = { ...target.reactions }
      if (before) reactions[before] = Math.max(0, (reactions[before] ?? 0) - 1)
      if (kind) reactions[kind] = (reactions[kind] ?? 0) + 1
      return { ...target, reactions }
    }
    comments.update((root) => ({ ...recount(root), replies: root.replies?.map(recount) }))
  }

  const remove = async (comment: Comment) => {
    try {
      await api.delete(`/me/comments/${comment.id}`, { version: comment.version })
      if (comment.parent_id) comments.update((item) => ({ ...item, replies: item.replies?.filter((reply) => reply.id !== comment.id) }))
      else if (comment.replies?.length) comments.update((item) => (item.id === comment.id ? { ...item, deleted: true, body: '' } : item))
      else comments.remove((item) => item.id === comment.id)
    } catch (failure) {
      failed(failure)
    }
  }

  const share = (comment: Comment) => {
    const url = `${window.location.origin}${location.pathname}#c-${comment.id}`
    void navigator.clipboard.writeText(url).then(() => set_note(t('dock.copied')), () => set_note(t('dock.failed')))
  }

  const item = (comment: Comment, thread: string) => (
    <CommentItem
      key={comment.id} comment={comment} mine={mine?.[comment.id]} own={profile?.id === comment.author.id}
      on_react={(kind) => void react(comment, kind)} on_share={() => share(comment)} on_delete={() => void remove(comment)}
      on_reply={() => (profile ? set_replying({ thread, to: comment.author.id === profile.id ? '' : `@${comment.author.handle} ` }) : sign_in())}
    />
  )

  return (
    <section id={embedded ? undefined : 'comments'} aria-label={t('comments.title')} className="talk">
      {!embedded && <h2>{t('comments.title')}</h2>}
      {profile ? (
        <Composer label={t('comments.add')} placeholder={t('comments.placeholder')} on_send={(body) => send(body)} />
      ) : (
        <p className="talk-invite lg"><Link className="btn btn-primary btn-small" to={`/login?next=${encodeURIComponent(location.pathname)}`}><Icon name="login" size={16} />{t('comments.sign_in')}</Link></p>
      )}
      {note && <p className="notice ok" role="status">{note}</p>}
      {error && <ErrorNotice error={error} />}
      {comments.items.length === 0 && !comments.loading && !comments.error && <p className="muted talk-empty">{t('comments.empty')}</p>}
      <ol className="thread">
        {comments.items.map((root) => (
          <li key={root.id}>
            {item(root, root.id)}
            {(Boolean(root.replies?.length) || replying?.thread === root.id) && (
              <ol className="replies">
                {root.replies?.map((reply) => <li key={reply.id}>{item(reply, root.id)}</li>)}
                {replying?.thread === root.id && (
                  <li><Composer key={replying.to} focus initial={replying.to} label={t('comments.reply')} placeholder={t('comments.reply_to', { name: spoken_name(root.author.display_name) })} on_send={(body) => send(body, root.id)} /></li>
                )}
              </ol>
            )}
          </li>
        ))}
      </ol>
      {comments.error && <ErrorNotice error={comments.error} retry={comments.retry} />}
      {comments.has_more && <button type="button" className="btn btn-ghost" onClick={comments.load_more} disabled={comments.loading}>{t('action.load_more')}</button>}
    </section>
  )
}
