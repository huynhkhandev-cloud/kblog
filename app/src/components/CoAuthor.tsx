import type { PostCard } from '../lib/api.types'
import { useI18n } from '../lib/i18n'
import { AiBadge } from './AiBadge'

/** Credit for the assistant beside the writer's name. */
export function CoAuthor({ post }: { post: Pick<PostCard, 'co_author'> }) {
  const { t } = useI18n()
  if (!post.co_author) return null
  return <span className="co-author"> {t('ai.with', { name: post.co_author.display_name })} <AiBadge author={post.co_author} /></span>
}
