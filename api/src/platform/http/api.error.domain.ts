/** The documented error body (`Error` in the OpenAPI contract). */
export interface ApiErrorField {
  readonly path: string;
  readonly issue: string;
}

export interface ApiError {
  readonly code: string;
  readonly message: string;
  readonly request_id: string;
  readonly fields?: readonly ApiErrorField[];
}

export const DEFAULT_ERROR_CODES: Readonly<Record<number, string>> = {
  400: 'bad_request', 401: 'unauthenticated', 403: 'forbidden', 404: 'not_found', 409: 'conflict', 413: 'payload_too_large',
  415: 'unsupported_media_type', 422: 'unprocessable', 429: 'rate_limited', 500: 'internal_error', 503: 'unavailable',
};
