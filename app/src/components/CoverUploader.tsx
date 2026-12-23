import { useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../lib/api.client'
import type { MediaState, UploadTicket } from '../lib/api.types'

const TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
const MAX_BYTES = 10 * 1024 * 1024
const POLL_MS = [2000, 4000, 8000, 15000]
const POLL_LIMIT_MS = 5 * 60 * 1000

interface CoverUploaderProps {
  cover_id?: string
  cover_alt: string
  preview_url?: string
  on_change: (cover_id: string | null, preview_url?: string) => void
  on_alt: (alt: string) => void
}

/** Checks type and size first, sends the file straight to storage, then polls until the worker is done. */
export function CoverUploader({ cover_id, cover_alt, preview_url, on_change, on_alt }: CoverUploaderProps) {
  const [state, set_state] = useState<'idle' | 'uploading' | 'processing' | 'failed'>('idle')
  const [message, set_message] = useState('')
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const fail = (text: string) => { set_state('failed'); set_message(text) }

  const poll = async (id: string) => {
    const started = Date.now()
    for (let attempt = 0; alive.current && Date.now() - started < POLL_LIMIT_MS; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, POLL_MS[Math.min(attempt, POLL_MS.length - 1)]))
      if (!alive.current) return
      try {
        const media = await api.get<MediaState>(`/me/media/${id}`)
        if (media.status === 'ready') { set_state('idle'); set_message(''); on_change(id, media.preview_url); return }
        if (media.status === 'failed') return fail('We could not process that image. Try another file.')
      } catch { /* keep polling until the deadline */ }
    }
    if (alive.current) fail('Processing is taking too long. Try again in a moment.')
  }

  const pick = async (file: File | undefined) => {
    if (!file) return
    if (!(TYPES as readonly string[]).includes(file.type)) return fail('Use a JPEG, PNG or WebP image.')
    if (file.size > MAX_BYTES) return fail('The image must be 10 MB or smaller.')
    set_state('uploading'); set_message('Uploading…')
    try {
      const ticket = await api.post<UploadTicket>('/me/media', { content_type: file.type, bytes: file.size })
      const sent = await fetch(ticket.upload_url, { method: 'PUT', headers: ticket.fields, body: file })
      if (!sent.ok) return fail('The upload did not go through. Try again.')
      await api.post(`/me/media/${ticket.id}/complete`)
      set_state('processing'); set_message('Processing…')
      await poll(ticket.id)
    } catch (error) {
      fail(error instanceof ApiError ? error.message : 'The upload failed. Try again.')
    }
  }

  return (
    <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="hint">Cover image</legend>
      {preview_url && cover_id && <img src={preview_url} alt="" style={{ width: '100%', borderRadius: 16 }} />}
      <input type="file" accept={TYPES.join(',')} aria-label="Choose a cover image" disabled={state === 'uploading' || state === 'processing'} onChange={(event) => void pick(event.target.files?.[0])} />
      <p className="hint" role="status" aria-live="polite">{message}</p>
      {cover_id && (
        <>
          <div className="field">
            <label htmlFor="cover-alt">Describe the image (required)</label>
            <input id="cover-alt" value={cover_alt} maxLength={160} onChange={(event) => on_alt(event.target.value)} />
          </div>
          <button type="button" className="btn btn-ghost btn-small" onClick={() => on_change(null)}>Remove cover</button>
        </>
      )}
    </fieldset>
  )
}
