import { api } from './api.client'
import type { MediaState, UploadTicket } from './api.types'

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024
const POLL_MS = [1000, 2000, 4000, 8000]
const POLL_LIMIT_MS = 2 * 60 * 1000

/** Sends an image to storage and waits until the worker has processed it. Resolves to its media id. */
export async function upload_image(file: File): Promise<string> {
  const ticket = await api.post<UploadTicket>('/me/media', { content_type: file.type, bytes: file.size })
  const sent = await fetch(ticket.upload_url, { method: 'PUT', headers: ticket.fields, body: file })
  if (!sent.ok) throw new Error('upload rejected')
  await api.post(`/me/media/${ticket.id}/complete`)
  const started = Date.now()
  for (let attempt = 0; Date.now() - started < POLL_LIMIT_MS; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS[Math.min(attempt, POLL_MS.length - 1)]))
    const media = await api.get<MediaState>(`/me/media/${ticket.id}`)
    if (media.status === 'ready') return ticket.id
    if (media.status === 'failed') break
  }
  throw new Error('image not processed')
}
