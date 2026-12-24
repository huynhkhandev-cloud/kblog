import { useEffect } from 'react'

/**
 * Writes the pointer position to --px and --py (each -1 to 1) on <html>, so stickers can lean toward it.
 * No React state: CSS reads the variables, and one animation frame coalesces the events.
 */
export function usePointerParallax() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !window.matchMedia('(pointer: fine)').matches) return
    const root = document.documentElement
    let frame = 0
    const move = (event: PointerEvent) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        root.style.setProperty('--px', String((event.clientX / window.innerWidth) * 2 - 1))
        root.style.setProperty('--py', String((event.clientY / window.innerHeight) * 2 - 1))
      })
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => {
      window.removeEventListener('pointermove', move)
      cancelAnimationFrame(frame)
    }
  }, [])
}
