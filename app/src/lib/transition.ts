import { flushSync } from 'react-dom'

/**
 * Applies a state change as a cross-fade: the browser snapshots the page before and after and blends the two,
 * so theme, language and filter changes do not snap. Elements with a `view-transition-name` glide instead.
 */
export function smooth(update: () => void): void {
  if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    update()
    return
  }
  document.startViewTransition(() => flushSync(update))
}
