import { useCallback, useEffect, useImperativeHandle, useRef, useState, type ClipboardEvent, type ReactNode, type Ref } from 'react'
import { api } from '../../lib/api.client'
import { html_to_markdown } from '../../lib/html.markdown'
import { useI18n } from '../../lib/i18n'
import type { MessageKey } from '../../lib/messages'
import { Icon, type IconName } from '../Icon'

export interface RichEditorHandle {
  insert: (text: string) => void
}

interface RichEditorProps {
  ref?: Ref<RichEditorHandle>
  value: string
  on_change: (markdown: string) => void
  /** Sits under the writing box: what can be added to the post. */
  actions?: ReactNode
  count: string
}

const STYLES: { block: string; label: MessageKey }[] = [
  { block: 'p', label: 'editor.style_text' }, { block: 'h2', label: 'editor.style_heading' }, { block: 'h3', label: 'editor.style_sub' },
]

const ICONS = new Set(['link'])

// Pressing a tool must not take the caret out of the text.
function Tool({ icon, label, act }: { icon: string; label: string; act: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onMouseDown={(event) => event.preventDefault()} onClick={act}>
      {ICONS.has(icon) ? <Icon name={icon as IconName} size={18} /> : <span className={`glyph glyph-${icon}`}>{icon === 'B' || icon === 'I' ? icon : ''}</span>}
    </button>
  )
}

/** A what-you-see writing box. The writer never meets Markdown; it is only how the text is stored. */
export function RichEditor({ ref, value, on_change, actions, count }: RichEditorProps) {
  const { t } = useI18n()
  const box = useRef<HTMLDivElement>(null)
  const written = useRef<string>(undefined)
  const range = useRef<Range>(undefined)
  const [loading, set_loading] = useState(false)
  const [link, set_link] = useState<string>()

  const emit = useCallback(() => {
    const node = box.current!
    const markdown = html_to_markdown(node)
    node.toggleAttribute('data-empty', !node.textContent?.trim() && !node.querySelector('li,img,hr'))
    written.current = markdown
    on_change(markdown)
  }, [on_change])

  // Text that arrives from outside (a saved draft, the AI) is drawn by the server, so it looks as it will when published.
  useEffect(() => {
    const node = box.current!
    if (value === written.current) return
    written.current = value
    node.toggleAttribute('data-empty', !value.trim())
    if (!value.trim()) { node.innerHTML = ''; return }
    let live = true
    set_loading(true)
    api.post<{ html: string }>('/me/preview', { markdown: value })
      .then((preview) => { if (live) node.innerHTML = preview.html }, () => { if (live) node.innerText = value })
      .finally(() => { if (live) set_loading(false) })
    return () => { live = false; written.current = undefined }
  }, [value])

  const remember = () => {
    const selection = window.getSelection()
    if (selection?.rangeCount && box.current?.contains(selection.anchorNode)) range.current = selection.getRangeAt(0).cloneRange()
  }
  // Only when the caret has left the box (the style menu, the link field) is the remembered place used.
  const restore = () => {
    const selection = window.getSelection()
    if (selection?.rangeCount && box.current?.contains(selection.anchorNode) && document.activeElement === box.current) return
    box.current?.focus()
    if (!range.current) return
    selection?.removeAllRanges()
    selection?.addRange(range.current)
  }
  // execCommand is deprecated in name only: every browser still edits contenteditable with it, undo history included.
  const run = (command: string, argument?: string) => {
    restore()
    document.execCommand('defaultParagraphSeparator', false, 'p')
    document.execCommand(command, false, argument)
    remember()
    emit()
  }

  useImperativeHandle(ref, () => ({ insert: (text: string) => run('insertText', text) }))

  const paste = (event: ClipboardEvent) => {
    event.preventDefault()
    document.execCommand('insertText', false, event.clipboardData.getData('text/plain'))
  }

  const add_link = () => {
    const url = link?.trim()
    set_link(undefined)
    if (!url) return
    const href = /^(https?:|mailto:)/i.test(url) ? url : `https://${url}`
    restore()
    if (window.getSelection()?.isCollapsed) run('insertText', href)
    else run('createLink', href)
  }

  return (
    <div className="rich">
      <div className="rich-bar">
        <div className="rich-tools" role="toolbar" aria-label={t('editor.formatting')}>
          <select aria-label={t('editor.style')} value="" onChange={(event) => run('formatBlock', event.target.value)}>
            <option value="" disabled hidden>Aa</option>
            {STYLES.map((style) => <option key={style.block} value={style.block}>{t(style.label)}</option>)}
          </select>
          <Tool icon="B" label={t('editor.tool_bold')} act={() => run('bold')} />
          <Tool icon="I" label={t('editor.tool_italic')} act={() => run('italic')} />
          <Tool icon="link" label={t('editor.tool_link')} act={() => { remember(); set_link(link === undefined ? '' : undefined) }} />
          <i aria-hidden="true" />
          <Tool icon="quote" label={t('editor.tool_quote')} act={() => run('formatBlock', 'blockquote')} />
          <Tool icon="code" label={t('editor.tool_code')} act={() => run('formatBlock', 'pre')} />
          <Tool icon="bullets" label={t('editor.tool_list')} act={() => run('insertUnorderedList')} />
          <Tool icon="numbers" label={t('editor.tool_numbers')} act={() => run('insertOrderedList')} />
        </div>
        <div className="rich-tools">
          <Tool icon="undo" label={t('editor.undo')} act={() => run('undo')} />
          <Tool icon="redo" label={t('editor.redo')} act={() => run('redo')} />
        </div>
      </div>
      {link !== undefined && (
        <div className="rich-link">
          <input autoFocus aria-label={t('editor.tool_link')} placeholder="https://" value={link} onChange={(event) => set_link(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); add_link() } if (event.key === 'Escape') set_link(undefined) }} />
          <button type="button" className="btn btn-primary btn-small" onClick={add_link}>{t('editor.link_add')}</button>
        </div>
      )}
      <div className="rich-frame">
        <div ref={box} className="rich-box prose" role="textbox" aria-multiline="true" aria-label={t('editor.body')} contentEditable={!loading} suppressContentEditableWarning
          data-placeholder={t(loading ? 'action.loading' : 'editor.placeholder')} onInput={emit} onPaste={paste} onKeyUp={remember} onMouseUp={remember} onBlur={remember} />
        <span className="rich-count">{count}</span>
      </div>
      {actions && <div className="rich-actions">{actions}</div>}
    </div>
  )
}
