import { useId, type ReactNode } from 'react'

export interface SwitcherOption<T extends string> { value: T; label: string; content: ReactNode }

interface SwitcherProps<T extends string> {
  label: string
  options: readonly SwitcherOption<T>[]
  value: T
  on_change: (value: T) => void
  className?: string
}

/** A glass track with a thumb that slides to the chosen option. Equal-width cells, so the thumb moves by whole cells in CSS. */
export function Switcher<T extends string>({ label, options, value, on_change, className = '' }: SwitcherProps<T>) {
  const thumb_name = `thumb-${useId().replace(/[^a-z0-9]/gi, '')}`
  const index = Math.max(0, options.findIndex((option) => option.value === value))
  return (
    <div className={`switcher lg-track ${className}`} role="radiogroup" aria-label={label} style={{ '--count': options.length, '--index': index } as React.CSSProperties}>
      <span className="switcher-thumb lg-thumb" aria-hidden="true" style={{ viewTransitionName: thumb_name }} />
      {options.map((option) => (
        <button key={option.value} type="button" role="radio" aria-checked={option.value === value} aria-label={option.label} title={option.label} className="switcher-cell" onClick={() => on_change(option.value)}>
          {option.content}
        </button>
      ))}
    </div>
  )
}
