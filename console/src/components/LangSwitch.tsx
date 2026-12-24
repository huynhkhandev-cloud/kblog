import { set_lang, useI18n } from '../hooks/useI18n'

export function LangSwitch() {
  const { lang, t } = useI18n()
  return (
    <div className="lang" role="group" aria-label={t('Language')}>
      {(['en', 'vi'] as const).map((code) => <button key={code} type="button" aria-pressed={lang === code} onClick={() => set_lang(code)}>{code.toUpperCase()}</button>)}
    </div>
  )
}
