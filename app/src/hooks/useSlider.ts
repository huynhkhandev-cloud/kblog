import { useEffect, useRef, useState, type CSSProperties } from 'react'

/** Measures the selected child of a track so a glass thumb can slide to it (`--x`, `--w`). */
export function useSlider<E extends HTMLElement>(selector: string, deps: readonly unknown[]) {
  const track = useRef<E>(null)
  const [thumb, set_thumb] = useState<{ x: number; w: number }>()

  useEffect(() => {
    const element = track.current
    if (!element) return
    const place = () => {
      const active = element.querySelector<HTMLElement>(selector)
      set_thumb(active ? { x: active.offsetLeft, w: active.offsetWidth } : undefined)
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(element)
    for (const child of element.children) observer.observe(child)
    return () => observer.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  const style = thumb ? ({ '--x': `${thumb.x}px`, '--w': `${thumb.w}px` } as CSSProperties) : undefined
  return { track, style, ready: thumb !== undefined }
}
