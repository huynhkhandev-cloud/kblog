import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import type { PostCard, Site, Term } from '../../lib/api.types'

const HEADLINE = ['Stories,', 'hot', 'takes', '&', 'tiny', 'rants.']

// Where each note lands, from the centre of the screen: x in vw, y in dvh, a turn, and when (in screens of scroll) it leaves.
const SLOTS = [
  { x: -31, y: -22, turn: -8, from: 0.1 },
  { x: 30, y: -27, turn: 7, from: 0.2 },
  { x: -28, y: 26, turn: 5, from: 0.3 },
  { x: 28, y: 22, turn: -6, from: 0.4 },
  { x: 0, y: 36, turn: 3, from: 0.5 },
] as const

interface Note { key: string; to?: string; label: string; title: string; hue: number }

function build_notes(posts: readonly PostCard[], terms: readonly Term[]): Note[] {
  const from_posts = posts.slice(0, SLOTS.length).map((post, index): Note => ({ key: post.id, to: `/posts/${post.slug}`, label: post.category.name, title: post.title, hue: index }))
  const from_terms = terms.map((term, index): Note => ({ key: term.id, to: `/categories/${term.slug}`, label: 'Category', title: term.name, hue: index + 2 }))
  return [...from_posts, ...from_terms].slice(0, SLOTS.length)
}

interface HeroPinProps {
  site?: Site
  posts: readonly PostCard[]
  terms: readonly Term[]
}

/** A tall section with a pinned stage: the headline stays, notes fly out of it as you scroll. */
export function HeroPin({ site, posts, terms }: HeroPinProps) {
  const notes = build_notes(posts, terms)
  return (
    <section className="pin hero-pin" aria-labelledby="home-title">
      <div className="pin-stage">
        <div className="hero-core">
          <h1 id="home-title" aria-label="Stories, hot takes and tiny rants.">
            {HEADLINE.map((word, index) => (
              <span key={word} className="word" aria-hidden="true" style={{ '--i': index } as CSSProperties}>
                {word === 'hot' ? <span className="app-ink">hot</span> : word}
              </span>
            ))}
          </h1>
          <p className="muted rise" style={{ '--d': '350ms' } as CSSProperties}>{site?.description ?? 'A place to write and read.'}</p>
          <div className="row rise" style={{ '--d': '450ms', justifyContent: 'center' } as CSSProperties}>
            <Link className="btn btn-primary" to="/search">Search articles</Link>
            {site?.registration_open && <Link className="btn btn-ghost" to="/register">Join and write</Link>}
          </div>
          <p className="scroll-hint muted" aria-hidden="true">scroll</p>
        </div>
        <ul className="notes">
          {notes.map((note, index) => {
            const slot = SLOTS[index]!
            const style = { '--x': `${slot.x}vw`, '--y': `${slot.y}dvh`, '--turn': `${slot.turn}deg`, '--from': `${slot.from * 100}dvh`, '--to': `${slot.from * 100 + 70}dvh`, '--hue': note.hue } as CSSProperties
            return (
              <li key={note.key} className="note" style={style}>
                <Link className="note-card lg lg-strong" to={note.to ?? '/'}>
                  <span className="tile" aria-hidden="true">{note.label.slice(0, 1)}</span>
                  <span className="note-text"><small>{note.label}</small><strong>{note.title}</strong></span>
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
