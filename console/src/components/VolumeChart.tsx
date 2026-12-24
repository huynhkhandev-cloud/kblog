import type { Day } from '../lib/api.types'
import { useI18n } from '../hooks/useI18n'

const SERIES = [
  { key: 'signups', label: 'Signups', opacity: 1 },
  { key: 'first_publications', label: 'First posts', opacity: 0.72 },
  { key: 'comments', label: 'Comments', opacity: 0.48 },
  { key: 'reports', label: 'Reports', opacity: 0.28 },
] as const

const HEIGHT = 160
const BAR = 10
const GAP = 2
const GROUP_GAP = 14

/** Grouped bars with the same numbers as the table beside it, which carries the accessible text. */
export function VolumeChart({ days }: { days: readonly Day[] }) {
  const { t } = useI18n()
  const peak = Math.max(1, ...days.flatMap((day) => SERIES.map((series) => day[series.key])))
  const group_width = SERIES.length * (BAR + GAP) + GROUP_GAP
  return (
    <figure className="panel lg" style={{ margin: 0 }}>
      <svg role="img" aria-label={t('Daily activity chart; the table below lists the same values')} viewBox={`0 0 ${Math.max(1, days.length) * group_width} ${HEIGHT + 22}`} style={{ width: '100%', maxHeight: 240 }}>
        {days.map((day, index) => (
          <g key={day.day} transform={`translate(${index * group_width}, 0)`}>
            {SERIES.map((series, position) => {
              const value = day[series.key]
              const height = (value / peak) * HEIGHT
              return (
                <rect key={series.key} x={position * (BAR + GAP)} y={HEIGHT - height} width={BAR} height={height} rx={2} fill="var(--accent)" opacity={series.opacity}>
                  <title>{`${day.day} ${t(series.label)}: ${value}`}</title>
                </rect>
              )
            })}
            <text x={(SERIES.length * (BAR + GAP)) / 2} y={HEIGHT + 14} textAnchor="middle" fontSize="8" fill="var(--text-muted)">{day.day.slice(5)}</text>
          </g>
        ))}
      </svg>
      <figcaption className="hint" style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
        {SERIES.map((series) => <span key={series.key}><span aria-hidden="true" style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: 'var(--accent)', opacity: series.opacity, marginRight: 6 }} />{t(series.label)}</span>)}
      </figcaption>
    </figure>
  )
}
