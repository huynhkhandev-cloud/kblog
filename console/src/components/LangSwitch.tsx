import { set_lang, useI18n } from '../hooks/useI18n'

/** Segmented control with a glass thumb that slides to the chosen language. */
export function LangSwitch() {
  const { lang, t } = useI18n()
  return (
    <div className="lang lg-track" role="group" aria-label={t('Language')} data-lang={lang}>
      <i className="lg-thumb" aria-hidden="true" />
      {(['vi', 'en'] as const).map((code) => <button key={code} type="button" aria-pressed={lang === code} onClick={() => set_lang(code)}>{code.toUpperCase()}</button>)}
    </div>
  )
}
