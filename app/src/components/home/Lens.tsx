import { useSlider } from '../../hooks/useSlider'

export interface LensItem { id: string; label: string }

interface LensProps {
  label: string
  items: readonly LensItem[]
  value: string
  on_change: (id: string) => void
}

/** A segmented control with a glass lens that slides to the chosen segment. */
export function Lens({ label, items, value, on_change }: LensProps) {
  const { track, style, ready } = useSlider<HTMLDivElement>('[aria-checked="true"]', [value, items])

  return (
    <div className="lens-wrap">
      <div ref={track} className="lens lg-track" role="radiogroup" aria-label={label} style={style} data-ready={ready ? '' : undefined}>
        <span className="lens-thumb lg-thumb" aria-hidden="true" />
        {items.map((item) => (
          <button key={item.id} type="button" role="radio" aria-checked={item.id === value} className="lens-item" onClick={() => on_change(item.id)}>{item.label}</button>
        ))}
      </div>
    </div>
  )
}
