import { useEffect, useRef, useState, type DragEvent, type Ref } from 'react'
import { useAsync } from '../../hooks/useAsync'
import { api, ApiError } from '../../lib/api.client'
import type { MediaState } from '../../lib/api.types'
import { useI18n } from '../../lib/i18n'
import { IMAGE_MAX_BYTES, IMAGE_TYPES, upload_image } from '../../lib/media.upload'
import { Icon } from '../Icon'

interface CoverUploaderProps {
  input_ref?: Ref<HTMLInputElement>
  cover_id?: string
  cover_alt: string
  preview_url?: string
  on_change: (cover_id: string | null, preview_url?: string) => void
  on_alt: (alt: string) => void
}

/** The wide drop area above the title: checks the file, sends it to storage and waits for processing. */
export function CoverUploader({ input_ref, cover_id, cover_alt, preview_url, on_change, on_alt }: CoverUploaderProps) {
  const { t } = useI18n()
  const [busy, set_busy] = useState(false)
  const [message, set_message] = useState('')
  const [over, set_over] = useState(false)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  // A post opened again has only the cover's id, so its picture is asked for.
  const stored = useAsync((signal) => (cover_id && !preview_url ? api.get<MediaState>(`/me/media/${cover_id}`, undefined, signal) : Promise.resolve(undefined)), [cover_id, preview_url])
  const picture = preview_url ?? stored.data?.preview_url

  const pick = async (file: File | undefined) => {
    if (!file || busy) return
    if (!(IMAGE_TYPES as readonly string[]).includes(file.type) || file.size > IMAGE_MAX_BYTES) return set_message(t('postbox.photo_rules'))
    set_busy(true)
    set_message('')
    try {
      const id = await upload_image(file)
      const media = await api.get<MediaState>(`/me/media/${id}`)
      if (alive.current) on_change(id, media.preview_url)
    } catch (error) {
      if (alive.current) set_message(error instanceof ApiError ? error.message : t('postbox.photo_failed'))
    } finally {
      if (alive.current) set_busy(false)
    }
  }

  const drop = (event: DragEvent) => {
    event.preventDefault()
    set_over(false)
    void pick(event.dataTransfer.files[0])
  }

  const input = <input ref={input_ref} type="file" accept={IMAGE_TYPES.join(',')} disabled={busy} onChange={(event) => { void pick(event.target.files?.[0]); event.target.value = '' }} />

  return (
    <div className="cover" onDragOver={(event) => { event.preventDefault(); set_over(true) }} onDragLeave={() => set_over(false)} onDrop={drop} data-over={over || undefined}>
      {cover_id ? (
        <>
          <figure>
            {picture && <img src={picture} alt="" />}
            <figcaption>
              <label className="cover-action"><Icon name="image" size={16} />{t(busy ? 'editor.uploading' : 'editor.cover_change')}{input}</label>
              <button type="button" className="cover-action" onClick={() => on_change(null)}><Icon name="cross" size={16} />{t('editor.cover_remove')}</button>
            </figcaption>
          </figure>
          <input className="cover-alt" aria-label={t('editor.cover_alt')} placeholder={t('editor.cover_alt')} value={cover_alt} maxLength={160} onChange={(event) => on_alt(event.target.value)} />
        </>
      ) : (
        <label className="cover-drop">
          <Icon name="image" />
          <span><strong>{t(busy ? 'editor.uploading' : 'editor.cover_add')}</strong><small>{t('editor.cover_hint')}</small></span>
          {input}
        </label>
      )}
      <p className="cover-message" role="status" aria-live="polite">{message}</p>
    </div>
  )
}
