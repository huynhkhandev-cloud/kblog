import { Link } from 'react-router'

interface TickerProps {
  items: readonly { id: string; slug: string; name: string }[]
}

/** An endless strip of categories. The second copy exists only to make the loop seamless, so it is hidden from readers. */
// Few categories would leave a gap at the end of the loop, so each set repeats them until it is wide enough.
const MIN_ITEMS = 14

export function Ticker({ items }: TickerProps) {
  const repeated = Array.from({ length: Math.max(1, Math.ceil(MIN_ITEMS / Math.max(items.length, 1))) }, () => items).flat()
  const set = (hidden: boolean) => (
    <div className="ticker-set" aria-hidden={hidden || undefined}>
      {repeated.map((term, index) => (
        <span key={`${term.id}-${index}`} style={{ padding: 0 }}>
          <Link to={`/categories/${term.slug}`} tabIndex={hidden ? -1 : undefined}>{term.name}</Link>
          <i aria-hidden="true">✦</i>
        </span>
      ))}
    </div>
  )
  return (
    <nav className="ticker" aria-label="Categories">
      <div className="ticker-track">{set(false)}{set(true)}</div>
    </nav>
  )
}
