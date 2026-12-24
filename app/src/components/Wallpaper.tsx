/** Loud stickers drifting behind the page: an ambient layer, hidden from assistive tech and from the pointer. */
export function Wallpaper() {
  return (
    <div className="wallpaper" aria-hidden="true">
      <span className="shape shape-ring" />
      <span className="shape shape-star" />
      <span className="shape shape-dot" />
      <span className="shape shape-bar" />
    </div>
  )
}
