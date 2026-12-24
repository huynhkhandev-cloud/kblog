import { useI18n } from '../hooks/useI18n'
import { useTheme } from '../hooks/useTheme'
import { Icon } from './Icon'

/** A day and night switch: the sun rolls across the sky and becomes the moon. */
export function ThemeSwitch() {
  const { t } = useI18n()
  const { theme, toggle } = useTheme()
  const dark = theme === 'dark'
  return (
    <button type="button" role="switch" aria-checked={dark} aria-label={t('Use dark theme')} className="sky" onClick={toggle}>
      {/* Three stars at night, one cloud by day, drawn behind the knob. */}
      {dark ? <><i className="star" /><i className="star" /><i className="star" /></> : <i className="cloud" />}
      <span><Icon name={dark ? 'moon' : 'sun'} size={16} /></span>
    </button>
  )
}
