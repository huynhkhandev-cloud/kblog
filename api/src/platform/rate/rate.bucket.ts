const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export interface Bucket {
  readonly name: string;
  readonly limit: number;
  readonly ttl: number;
  /** Counted per signed-in user when one exists, otherwise per IP. */
  readonly per: 'ip' | 'user';
}

export const BUCKETS: readonly Bucket[] = [
  { name: 'read', limit: 1200, ttl: MINUTE, per: 'ip' },
  { name: 'image', limit: 3000, ttl: MINUTE, per: 'ip' },
  { name: 'mail', limit: 3, ttl: HOUR, per: 'ip' },
  { name: 'auth', limit: 10, ttl: 15 * MINUTE, per: 'ip' },
  { name: 'member', limit: 120, ttl: MINUTE, per: 'user' },
  { name: 'write', limit: 30, ttl: MINUTE, per: 'user' },
  { name: 'comment', limit: 5, ttl: MINUTE, per: 'user' },
  { name: 'report', limit: 5, ttl: HOUR, per: 'user' },
  { name: 'upload', limit: 20, ttl: HOUR, per: 'user' },
  { name: 'staff', limit: 120, ttl: MINUTE, per: 'user' },
  { name: 'decide', limit: 30, ttl: MINUTE, per: 'user' },
];

const MAIL_PATHS = /\/public\/auth\/(register|resend|forgot)$/;
const AUTH_PATHS = /\/public\/auth\/(verify|reset|login|logout|oidc)/;

/** Names the bucket an operation draws from, from its method and path alone. */
export function bucket_for(method: string, path: string): string {
  const read = method === 'GET' || method === 'HEAD';
  if (MAIL_PATHS.test(path)) return 'mail';
  if (AUTH_PATHS.test(path)) return 'auth';
  if (/\/public\/posts\/[^/]+\/covers\//.test(path)) return 'image';
  if (path.includes('/public/')) return 'read';
  if (path.includes('/console/')) return read ? 'staff' : 'decide';
  if (/\/me\/media(\/|$)/.test(path)) return read ? 'member' : 'upload';
  if (/\/me\/posts\/[^/]+\/comments$/.test(path) && method === 'POST') return 'comment';
  if (method === 'POST' && path.endsWith('/me/reports')) return 'report';
  return read ? 'member' : 'write';
}
