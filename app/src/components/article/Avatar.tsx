import type { CSSProperties } from 'react'
import { hue_of } from '../../lib/hue'
import { spoken_name } from '../../lib/names'

/** The first letter of the name on the person's own colour. Decorative: the name is always written beside it. */
export function Avatar({ name }: { name: string }) {
  return <span className="avatar" style={{ '--hue': hue_of(name) } as CSSProperties} aria-hidden="true">{spoken_name(name).charAt(0).toUpperCase()}</span>
}
