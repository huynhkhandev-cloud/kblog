const BASE = '/api/v1'

export interface FieldIssue { path: string; issue: string }

/** The documented error body: a stable code, a safe message and the request id to quote to support. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly request_id?: string
  readonly fields: FieldIssue[]
  readonly retry_after?: number

  constructor(status: number, code: string, message: string, request_id?: string, fields: FieldIssue[] = [], retry_after?: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.request_id = request_id
    this.fields = fields
    this.retry_after = retry_after
  }
}

type Query = Record<string, string | number | undefined>

function url(path: string, query?: Query): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(query ?? {})) if (value !== undefined && value !== '') search.set(key, String(value))
  const text = search.toString()
  return `${BASE}${path}${text ? `?${text}` : ''}`
}

/** The URL a read uses; also the key under which the server seeds its answer. */
export const seed_key = (path: string, query?: Query): string => url(path, query)

export async function request<T>(method: string, path: string, options: { query?: Query; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(url(path, options.query), {
      method,
      credentials: 'same-origin',
      signal: options.signal,
      headers: options.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(0, 'NETWORK', 'Cannot reach the server. Check your connection and try again.')
  }
  if (response.ok) return (response.status === 204 ? undefined : await response.json().catch(() => undefined)) as T
  const body = (await response.json().catch(() => ({}))) as { code?: string; message?: string; request_id?: string; fields?: FieldIssue[] }
  const retry = Number(response.headers.get('Retry-After')) || undefined
  throw new ApiError(response.status, body.code ?? 'ERROR', body.message ?? 'Something went wrong.', body.request_id, body.fields, retry)
}

export const api = {
  get: <T>(path: string, query?: Query, signal?: AbortSignal) => request<T>('GET', path, { query, signal }),
  post: <T = void>(path: string, body?: unknown) => request<T>('POST', path, { body }),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, { body }),
  put: <T = void>(path: string, body?: unknown) => request<T>('PUT', path, { body }),
  delete: <T = void>(path: string, query?: Query) => request<T>('DELETE', path, { query }),
}

/** A `status` response that also exposes the HTTP code, for the 201 vs 200 receipt on reports. */
export async function post_with_status<T>(path: string, body: unknown): Promise<{ status: number; data: T }> {
  const response = await fetch(url(path), { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!response.ok) {
    const failure = (await response.json().catch(() => ({}))) as { code?: string; message?: string; request_id?: string }
    throw new ApiError(response.status, failure.code ?? 'ERROR', failure.message ?? 'Something went wrong.', failure.request_id)
  }
  return { status: response.status, data: (await response.json()) as T }
}
