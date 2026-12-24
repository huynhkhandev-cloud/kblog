import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useI18n } from '../hooks/useI18n'
import { Icon, type IconName } from './Icon'

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.userAgent)

/** ⌘K: type a page name and go there. */
export function JumpSearch({ pages }: { pages: readonly (readonly [string, IconName, string])[] }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const dialog = useRef<HTMLDialogElement>(null)
  const [text, set_text] = useState('')
  const found = pages.filter(([, , label]) => t(label).toLowerCase().includes(text.trim().toLowerCase()))
  const open = () => { set_text(''); if (!dialog.current?.open) dialog.current?.showModal() }
  const go = (to: string) => { dialog.current?.close(); navigate(to) }

  useEffect(() => {
    const on_key = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return
      event.preventDefault()
      set_text('')
      if (!dialog.current?.open) dialog.current?.showModal()
    }
    window.addEventListener('keydown', on_key)
    return () => window.removeEventListener('keydown', on_key)
  }, [])

  return (
    <>
      <button type="button" className="jump" onClick={open} aria-label={t('Jump to a page')}>
        <Icon name="search" size={17} /><span>{t('Jump to a page')}</span><kbd>{IS_MAC ? '⌘K' : 'Ctrl K'}</kbd>
      </button>
      <dialog ref={dialog} className="jump-dialog" aria-label={t('Jump to a page')} onClick={(event) => { if (event.target === dialog.current) dialog.current?.close() }}>
        <form onSubmit={(event) => { event.preventDefault(); const first = found[0]; if (first) go(first[0]) }}>
          <input autoFocus value={text} onChange={(event) => set_text(event.target.value)} placeholder={t('Jump to a page')} aria-label={t('Jump to a page')} />
          <ul>{found.map(([to, icon, label]) => <li key={to}><button type="button" onClick={() => go(to)}><Icon name={icon} />{t(label)}</button></li>)}</ul>
          {found.length === 0 && <p className="muted">{t('No page matches.')}</p>}
        </form>
      </dialog>
    </>
  )
}
