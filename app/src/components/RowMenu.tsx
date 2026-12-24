import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from './Icon'

/** The "…" beside a row. Closes on a choice, a click elsewhere or Escape. */
export function RowMenu({ label, children }: { label: string; children: ReactNode }) {
  const [open, set_open] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) set_open(false) }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') set_open(false) }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape) }
  }, [open])

  return (
    <div className="row-menu" ref={box}>
      <button type="button" className="row-dots" aria-label={label} aria-expanded={open} onClick={() => set_open((was) => !was)}><Icon name="dots" /></button>
      {open && <div className="row-menu-list" onClick={() => set_open(false)}>{children}</div>}
    </div>
  )
}
