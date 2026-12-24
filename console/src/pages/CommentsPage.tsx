import { useState } from 'react'
import { ListShell, StatusTabs } from '../components/ListShell'
import { ReasonDialog } from '../components/ReasonDialog'
import { usePaged } from '../hooks/usePaged'
import { api } from '../lib/api.client'
import type { Page, StaffComment } from '../lib/api.types'
import { useI18n } from '../hooks/useI18n'

const STATES = ['pending', 'visible', 'hidden'] as const

export function CommentsPage() {
  const { t, locale } = useI18n()
  const [status, set_status] = useState<(typeof STATES)[number]>('pending')
  const list = usePaged((cursor, signal) => api.get<Page<StaffComment>>('/console/comments', { status, cursor }, signal), [status])
  const [target, set_target] = useState<{ comment: StaffComment; action: 'approve' | 'hide' }>()
  return (
    <div className="stack">
      <h1>{t('Comment review')}</h1>
      <StatusTabs label={t('Comment state')} value={status} options={STATES} on_change={set_status} />
      <ListShell {...list} key_of={(comment) => comment.id} empty={t('No {status} comments.', { status: t(status) })} row={(comment) => (
        <>
          <span className="grow">
            <span className="hint" style={{ display: 'block' }}>{comment.author.display_name} · {new Date(comment.created_at).toLocaleString(locale)}</span>
            <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{comment.body}</span>
          </span>
          {comment.status !== 'visible' && <button type="button" className="btn btn-primary btn-small" onClick={() => set_target({ comment, action: 'approve' })}>{t('Approve')}</button>}
          {comment.status !== 'hidden' && <button type="button" className="btn btn-danger btn-small" onClick={() => set_target({ comment, action: 'hide' })}>{t('Hide')}</button>}
        </>
      )} />
      <ReasonDialog open={target !== undefined} title={target?.action === 'approve' ? t('Approve comment') : t('Hide comment')} danger={target?.action === 'hide'} confirm_label={target?.action === 'approve' ? t('Approve') : t('Hide')}
        summary={target ? `“${target.comment.body.slice(0, 120)}”` : ''} on_cancel={() => set_target(undefined)}
        on_confirm={async (reason) => {
          if (!target) return
          await api.post(`/console/comments/${target.comment.id}/decision`, { action: target.action, version: target.comment.version, reason })
          list.remove((item) => item.id === target.comment.id)
          set_target(undefined)
        }} />
    </div>
  )
}
