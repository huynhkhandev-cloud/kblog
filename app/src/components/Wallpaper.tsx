import type { CSSProperties } from 'react'

const BLOBS = [
  { color: '#ff6a1a', box: { top: '-12vh', right: '-8vw', height: '70vh', width: '62vw', rotate: '-18deg' }, travel: 260 },
  { color: '#ffb547', box: { top: '34vh', left: '-14vw', height: '56vh', width: '52vw', rotate: '24deg' }, travel: -190 },
  { color: '#2f7cf6', box: { bottom: '-18vh', right: '6vw', height: '62vh', width: '56vw', rotate: '12deg' }, travel: -300 },
  { color: '#14b8a6', box: { top: '8vh', left: '18vw', height: '40vh', width: '34vw', rotate: '-32deg' }, travel: 140 },
] as const

const blob_style = (blob: (typeof BLOBS)[number]): CSSProperties => {
  const vars: Record<string, string | number> = { ...blob.box, '--c': blob.color, '--travel': blob.travel }
  return vars as CSSProperties
}

/** The colour behind the glass. Each field drifts at its own speed as the page scrolls (see .blob in app.css). */
export function Wallpaper() {
  return (
    <div className="wallpaper" aria-hidden="true">
      {BLOBS.map((blob) => (
        <span
          key={blob.color}
          data-blob
          className="blob"
          style={blob_style(blob)}
        />
      ))}
    </div>
  )
}
