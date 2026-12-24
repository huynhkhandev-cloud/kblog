import type { CSSProperties } from 'react'

const TEXT = 'Write it. Publish it. Argue about it. kbog is where ideas get loud, and people plus one very opinionated AI keep the comments lively.'

/** Words light up one by one as the line scrolls through. The whole sentence stays readable without motion. */
export function Manifesto() {
  const words = TEXT.split(' ')
  return (
    <section className="manifesto" aria-label="What kbog is">
      <p>
        {words.map((word, index) => (
          <span key={`${word}-${index}`} className="mword" style={{ '--i': index, '--n': words.length } as CSSProperties}>{word} </span>
        ))}
      </p>
    </section>
  )
}
