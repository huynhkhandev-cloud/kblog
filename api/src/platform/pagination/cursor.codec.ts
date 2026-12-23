import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';

const FORMAT_VERSION = 1;
const CURSOR_TTL_MS = 30 * 60 * 1000;
const MAX_CURSOR_LENGTH = 1024;

export interface CursorPosition {
  /** Sort time of the last row, ISO 8601. */
  readonly t: string;
  /** Id of the last row. */
  readonly i: string;
}

export interface CursorScope {
  readonly route: string;
  /** Normalized filters. A cursor is only valid for the filters it was made with. */
  readonly filters: Readonly<Record<string, string | undefined>>;
  /** Private lists bind the cursor to a user and role. */
  readonly principal?: string;
}

export class InvalidCursorError extends Error {
  constructor() {
    super('The cursor is invalid or has expired');
    this.name = 'InvalidCursorError';
  }
}

/** Signed, expiring, scope-bound cursors. The payload is not secret, only tamper-evident. */
export class CursorCodec {
  private readonly key: Buffer;

  constructor(secret: Buffer, private readonly now: () => number = Date.now) {
    this.key = Buffer.from(hkdfSync('sha256', secret, Buffer.alloc(0), 'kbog/cursor/v1', 32));
  }

  encode(position: CursorPosition, scope: CursorScope): string {
    const payload = Buffer.from(JSON.stringify({ v: FORMAT_VERSION, s: this.scope_digest(scope), t: position.t, i: position.i, e: this.now() + CURSOR_TTL_MS })).toString('base64url');
    return `${payload}.${this.sign(payload)}`;
  }

  decode(cursor: string, scope: CursorScope): CursorPosition {
    try {
      if (cursor.length > MAX_CURSOR_LENGTH) throw new InvalidCursorError();
      const [payload, signature, extra] = cursor.split('.');
      if (!payload || !signature || extra !== undefined) throw new InvalidCursorError();
      const expected = Buffer.from(this.sign(payload));
      const given = Buffer.from(signature);
      if (expected.length !== given.length || !timingSafeEqual(expected, given)) throw new InvalidCursorError();
      const body = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<string, unknown>;
      if (body.v !== FORMAT_VERSION || body.s !== this.scope_digest(scope) || typeof body.e !== 'number' || body.e < this.now()
        || typeof body.t !== 'string' || typeof body.i !== 'string' || Number.isNaN(Date.parse(body.t))) throw new InvalidCursorError();
      return { t: body.t, i: body.i };
    } catch (error) {
      throw error instanceof InvalidCursorError ? error : new InvalidCursorError();
    }
  }

  private sign(payload: string): string {
    return createHmac('sha256', this.key).update(payload).digest('base64url');
  }

  private scope_digest(scope: CursorScope): string {
    const filters = Object.entries(scope.filters).filter(([, value]) => value !== undefined).sort(([a], [b]) => a.localeCompare(b));
    return createHmac('sha256', this.key).update(JSON.stringify([scope.route, filters, scope.principal ?? ''])).digest('base64url').slice(0, 22);
  }
}
