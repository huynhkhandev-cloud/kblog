import { Link } from 'react-router'
import type { Comment, ReactionKind } from '../../lib/api.types'
import { useI18n } from '../../lib/i18n'
import { spoken_name } from '../../lib/names'
import { AiBadge } from '../AiBadge'
import { Avatar } from './Avatar'
import { ReactionButton, ReactionSummary } from './Reactions'

interface CommentItemProps {
  comment: Comment
  mine?: ReactionKind
  own: boolean
  on_react: (kind: ReactionKind | undefined) => void
  on_reply?: () => void
  on_share: () => void
  on_delete: () => void
}

export function CommentItem({ comment, mine, own, on_react, on_reply, on_share, on_delete }: CommentItemProps) {
  const { t, date } = useI18n()
  if (comment.deleted) return <div className="comment-row" id={`c-${comment.id}`}><p className="bubble muted">{t('comments.removed')}</p></div>

  return (
    <div className="comment-row" id={`c-${comment.id}`} data-ai={comment.author.is_ai ? '' : undefined}>
      <Avatar name={comment.author.display_name} />
      <div className="bubble-column">
        <div className="bubble">
          <div className="meta"><Link to={`/people/${comment.author.handle}`}>{spoken_name(comment.author.display_name)}</Link><AiBadge author={comment.author} /></div>
          <p>{comment.body}</p>
          <ReactionSummary counts={comment.reactions} />
        </div>
        <div className="bubble-actions">
          <ReactionButton mine={mine} on_pick={on_react} />
          {on_reply && <button type="button" className="bubble-action" onClick={on_reply}>{t('comments.reply')}</button>}
          <button type="button" className="bubble-action" onClick={on_share}>{t('comments.share')}</button>
          {own && <button type="button" className="bubble-action" onClick={on_delete}>{t('comments.delete')}</button>}
          <time dateTime={comment.created_at} title={new Date(comment.created_at).toLocaleString()}>{date(comment.created_at)}</time>
        </div>
      </div>
    </div>
  )
}
