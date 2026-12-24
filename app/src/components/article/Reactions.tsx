import { useState } from 'react'
import { useI18n } from '../../lib/i18n'
import type { ReactionKind } from '../../lib/api.types'

export const REACTIONS: Readonly<Record<ReactionKind, string>> = { like: '👍', love: '❤️', haha: '😆', wow: '😮', sad: '😢', angry: '😡' }
const KINDS = Object.keys(REACTIONS) as ReactionKind[]

/** The row of faces opens on hover or keyboard focus; on touch screens the button opens it. */
export function ReactionButton({ mine, on_pick }: { mine?: ReactionKind; on_pick: (kind: ReactionKind | undefined) => void }) {
  const { t } = useI18n()
  const [open, set_open] = useState(false)
  const pick = (kind: ReactionKind | undefined) => {
    set_open(false)
    on_pick(kind)
  }
  return (
    <span className="react" data-open={open ? '' : undefined} onMouseLeave={() => set_open(false)}>
      <button
        type="button" className="bubble-action" data-mine={mine} aria-pressed={mine !== undefined}
        onClick={() => (window.matchMedia('(hover: none)').matches && !open ? set_open(true) : pick(mine ? undefined : 'like'))}
      >
        {mine ? `${REACTIONS[mine]} ${t(`react.${mine}`)}` : t('react.like')}
      </button>
      <span className="react-picker" role="group" aria-label={t('react.pick')}>
        {KINDS.map((kind) => (
          <button key={kind} type="button" data-tip={t(`react.${kind}`)} aria-label={t(`react.${kind}`)} onClick={(event) => { event.currentTarget.blur(); pick(kind === mine ? undefined : kind) }}>{REACTIONS[kind]}</button>
        ))}
      </span>
    </span>
  )
}

export function ReactionSummary({ counts }: { counts: Partial<Record<ReactionKind, number>> }) {
  const { t } = useI18n()
  const used = KINDS.filter((kind) => (counts[kind] ?? 0) > 0).sort((a, b) => counts[b]! - counts[a]!)
  if (used.length === 0) return null
  const total = used.reduce((sum, kind) => sum + counts[kind]!, 0)
  return (
    <span className="react-summary" title={used.map((kind) => `${t(`react.${kind}`)}: ${counts[kind]}`).join(', ')}>
      {used.slice(0, 3).map((kind) => <span key={kind}>{REACTIONS[kind]}</span>)}
      <b>{total}</b>
    </span>
  )
}
