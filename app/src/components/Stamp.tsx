/** A round stamp with text running around it. It turns slowly; the face in the middle stays put. */
export function Stamp({ label, face }: { label: string; face: string }) {
  return (
    <div className="stamp" aria-hidden="true">
      <span className="stamp-disc" />
      <svg viewBox="0 0 120 120">
        <defs><path id="stamp-ring" d="M60 60 m-46 0 a46 46 0 1 1 92 0 a46 46 0 1 1 -92 0" /></defs>
        <text><textPath href="#stamp-ring" textLength="284" lengthAdjust="spacing">{label}</textPath></text>
      </svg>
      <span className="stamp-face">{face}</span>
    </div>
  )
}
