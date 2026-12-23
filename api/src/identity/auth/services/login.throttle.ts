import { HttpException, Injectable } from '@nestjs/common';
import { createHmac } from 'node:crypto';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_TRACKED = 50_000;

/** At most five password attempts per email in a fixed 15-minute window, anchored at the first attempt. In memory per replica. */
@Injectable()
export class LoginThrottle {
  private readonly windows = new Map<string, { count: number; ends_at: number }>();
  private readonly key = process.env.RATE_LIMIT_KEY ?? 'kbog-rate';

  consume(email: string): void {
    const at = Date.now();
    if (this.windows.size >= MAX_TRACKED) this.sweep(at);
    const id = createHmac('sha256', this.key).update(email.trim().toLowerCase()).digest('base64url');
    const current = this.windows.get(id);
    if (!current || current.ends_at <= at) {
      this.windows.set(id, { count: 1, ends_at: at + WINDOW_MS });
      return;
    }
    if (current.count >= MAX_ATTEMPTS) {
      const retry = Math.max(1, Math.ceil((current.ends_at - at) / 1000));
      throw new HttpException({ code: 'RATE_LIMITED', message: `Too many sign-in attempts. Try again in ${retry} seconds.` }, 429, { cause: retry });
    }
    this.windows.set(id, { count: current.count + 1, ends_at: current.ends_at });
  }

  private sweep(at: number): void {
    for (const [id, window] of this.windows) if (window.ends_at <= at) this.windows.delete(id);
  }
}
