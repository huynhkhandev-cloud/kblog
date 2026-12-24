import { useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import { KatiSafety, type Level } from '../components/KatiSafety'
import { ReasonDialog } from '../components/ReasonDialog'
import { Empty, ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { cap, useI18n } from '../hooks/useI18n'
import { usePaged } from '../hooks/usePaged'
import { useSession } from '../hooks/useSession'
import { api } from '../lib/api.client'
import type { Page, StaffComment } from '../lib/api.types'
import '../styles/posts.css'
import '../styles/comments.css'

const STATES = ['pending', 'visible', 'hidden'] as const
const CATEGORY: Record<string, string> = { spam: 'Spam', scam: 'Scam', abuse: 'Abuse', personal_data: 'Personal data', unsafe: 'Unsafe content', illegal: 'Illegal' }

interface Person { id: string; name: string }
type Action = 'hide_comment' | 'suspend_commenter' | 'hide_post' | 'suspend_post_author'
interface Finding { id: string; level: 'high' | 'watch'; category: string; reason: string; actions: Action[]; hidden_before: number; commenter: Person; post: { id: string; title: string; author: Person } | null }
interface CommentSafety { name: string; level: Level; summary: string | null; reviewed: string[]; findings: Finding[] }

export function CommentsPage() {
  const { t, lang, locale } = useI18n()
  const { profile } = useSession()
  const [status, set_status] = useState<(typeof STATES)[number]>('pending')
  const [chosen, set_chosen] = useState(false)
  const list = usePaged((cursor, signal) => api.get<Page<StaffComment>>('/console/comments', { status, cursor }, signal), [status])
  const safety = useAsync((signal) => api.get<CommentSafety>('/console/ai/safety/comments', { lang, status }, signal), [lang, status], true)
  const [target, set_target] = useState<{ comment: StaffComment; action: 'approve' | 'hide'; reason: string }>()
  const findings = new Map(safety.data?.findings.map((finding) => [finding.id, finding]))
  const reviewed = new Set(safety.data?.reviewed)
  // Flagged comments come first, the serious ones before the rest.
  const rank = (id: string) => { const finding = findings.get(id); return finding ? (finding.level === 'high' ? 0 : 1) : 2 }
  const shown = [...list.items].sort((a, b) => rank(a.id) - rank(b.id))

  // An empty queue has nothing to judge, so the first visit moves on to what readers can see.
  useEffect(() => {
    if (!chosen && status === 'pending' && !list.loading && !list.error && list.items.length === 0) { set_chosen(true); set_status('visible') }
  }, [chosen, status, list.loading, list.error, list.items.length])

  const suggestion = (finding: Finding, action: Action, comment: StaffComment) => {
    if (action === 'hide_comment') return <button key={action} type="button" className="do do-main" onClick={() => set_target({ comment, action: 'hide', reason: `${t(CATEGORY[finding.category] ?? '')}: ${finding.reason}` })}><Icon name="eye-off" size={15} />{t('Hide comment')}</button>
    if (action === 'hide_post') return finding.post && <Link key={action} className="do" to={`/posts/${finding.post.id}`}><Icon name="posts" size={15} />{t('Open the post to hide it')}</Link>
    const who = action === 'suspend_commenter' ? finding.commenter : finding.post?.author
    if (!who) return null
    const label = t(action === 'suspend_commenter' ? 'Suspend commenter {name}' : 'Suspend post author {name}', { name: who.name })
    // Only an admin can change accounts; editors are told to hand it over.
    return profile?.role === 'admin'
      ? <Link key={action} className="do" to={`/users/${who.id}`}><Icon name="lock" size={15} />{label}</Link>
      : <span key={action} className="do do-note"><Icon name="lock" size={15} />{label} · {t('ask an admin')}</span>
  }

  return (
    <div className="posts">
      <header className="posts-head">
        <h1>{t('Comment review')}</h1>
        <div className="states lg-track" role="group" aria-label={t('Comment state')}>
          {STATES.map((option) => <button key={option} type="button" className={status === option ? 'lg-thumb' : undefined} aria-pressed={status === option} onClick={() => { set_chosen(true); set_status(option) }}>{cap(t(option))}</button>)}
        </div>
      </header>

      <KatiSafety name={safety.data?.name ?? 'Kati'} level={safety.data?.level} summary={safety.data?.summary} loading={safety.loading} error={safety.error?.message} reload={safety.reload}
        note={safety.data?.reviewed.length ? t('{n} newest comments read', { n: safety.data.reviewed.length }) : undefined} />

      {list.items.length === 0 && list.loading && <Skeletons count={3} />}
      {list.error && <ErrorNotice error={list.error} retry={list.retry} />}
      {!list.loading && !list.error && list.items.length === 0 && <Empty>{t('No {status} comments.', { status: t(status) })}</Empty>}
      <ul className="talk">
        {shown.map((comment, index) => {
          const finding = findings.get(comment.id)
          return (
            <li key={comment.id} className="lg" data-level={finding?.level} style={{ '--n': index % 12 } as CSSProperties}>
              <header>
                <i aria-hidden="true">{comment.author.display_name.charAt(0).toUpperCase()}</i>
                <span>{comment.author.display_name}<small>@{comment.author.handle} · {new Date(comment.created_at).toLocaleString(locale)}</small></span>
                <Link to={`/posts/${comment.post_id}`}>{t('View post')}</Link>
              </header>
              <blockquote>{comment.body}</blockquote>
              {finding ? (
                <div className="verdict">
                  <p><b>{t('Breaks the rules')} · {t(CATEGORY[finding.category] ?? '')}</b>{finding.reason}{finding.hidden_before > 0 && <small>{t('{n} comments by this person were hidden before', { n: finding.hidden_before })}</small>}</p>
                  <div>{finding.actions.map((action) => suggestion(finding, action, comment))}</div>
                </div>
              ) : (
                <p className="clean">{safety.loading ? t('{name} is reviewing…', { name: safety.data?.name ?? 'Kati' }) : reviewed.has(comment.id) ? <><Icon name="check" size={15} />{t('No violation found')}</> : t('Not reviewed')}</p>
              )}
              <footer>
                {comment.status !== 'visible' && <button type="button" className="do" onClick={() => set_target({ comment, action: 'approve', reason: '' })}>{t('Approve')}</button>}
                {comment.status !== 'hidden' && !finding && <button type="button" className="do" onClick={() => set_target({ comment, action: 'hide', reason: '' })}>{t('Hide')}</button>}
              </footer>
            </li>
          )
        })}
      </ul>
      {list.has_more && <button type="button" className="posts-more" onClick={list.load_more} disabled={list.loading}>{list.loading ? t('Loading…') : t('Load more')}</button>}

      <ReasonDialog open={target !== undefined} title={target?.action === 'approve' ? t('Approve comment') : t('Hide comment')} danger={target?.action === 'hide'} confirm_label={target?.action === 'approve' ? t('Approve') : t('Hide')}
        summary={target ? `“${target.comment.body.slice(0, 120)}”` : ''} suggested_reason={target?.reason.slice(0, 500)} on_cancel={() => set_target(undefined)}
        on_confirm={async (reason) => {
          if (!target) return
          await api.post(`/console/comments/${target.comment.id}/decision`, { action: target.action, version: target.comment.version, reason })
          list.remove((item) => item.id === target.comment.id)
          set_target(undefined)
          safety.reload()
        }} />
    </div>
  )
}
