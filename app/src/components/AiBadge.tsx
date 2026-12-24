/** Marks the site's automated writer wherever its name appears. */
export function AiBadge({ author }: { author: { is_ai?: boolean } }) {
  if (!author.is_ai) return null
  return <span className="ai-badge" title="Written by the site's AI">AI</span>
}
