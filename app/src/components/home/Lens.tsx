import { useEffect, useRef, useState, type CSSProperties } from 'react'

export interface LensItem { id: string; label: string }

interface LensProps {
  label: string
  items: readonly LensItem[]
  value: string
  on_change: (id: string) => void
}

/** A segmented control with a glass lens that slides to the chosen segment. */
export function Lens({ label, items, value, on_change }: LensProps) {
  const track = useRef<HTMLDivElement>(null)
  const [thumb, set_thumb] = useState<{ x: number; w: number }>()

  useEffect(() => {
    const element = track.current
    if (!element) return
    const place = () => {
      const active = element.querySelector<HTMLElement>('[aria-checked="true"]')
      if (active) set_thumb({ x: active.offsetLeft, w: active.offsetWidth })
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(element)
    return () => observer.disconnect()
  }, [value, items])

  const style = thumb ? ({ '--x': `${thumb.x}px`, '--w': `${thumb.w}px` } as CSSProperties) : undefined
  return (
    <div className="lens-wrap">
      <div ref={track} className="lens lg-track" role="radiogroup" aria-label={label} style={style} data-ready={thumb ? '' : undefined}>
        <span className="lens-thumb lg-thumb" aria-hidden="true" />
        {items.map((item) => (
          <button key={item.id} type="button" role="radio" aria-checked={item.id === value} className="lens-item" onClick={() => on_change(item.id)}>{item.label}</button>
        ))}
      </div>
    </div>
  )
}
