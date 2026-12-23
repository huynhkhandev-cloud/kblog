import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { MailConnectionError, MailMessageError, Mailer, MailSmtpError, MailTimeoutError } from '@nestjs/mail';
import { new_uuid_v7 } from '../../../platform/id/uuid.v7.util.js';
import { MailOutboxRepository } from '../repositories/mail.outbox.repository.js';
import { MailSealer } from './mail.sealer.js';

export const MAIL_MAX_ATTEMPTS = 8;
const LEASE_MS = 120_000;
const SEND_TIMEOUT_MS = 30_000;
const POLL_MS = 1_000;
const BASE_DELAY_MS = 10_000;
const MAX_DELAY_MS = 3_600_000;
const COMMANDS = new Set(['greeting', 'EHLO', 'HELO', 'STARTTLS', 'AUTH', 'MAIL FROM', 'RCPT TO', 'DATA']);

export type MailTickResult = 'idle' | 'sent' | 'retry' | 'dead';

/** Safe to log: it names the failing step and reply code but never an address or server text. */
export function mail_failure_diagnostic(error: unknown): string {
  if (error instanceof MailMessageError) return 'invalid message';
  if (error instanceof MailTimeoutError) return 'SMTP timeout';
  if (error instanceof MailConnectionError) return 'SMTP connection';
  if (!(error instanceof MailSmtpError)) return 'job processing';
  const command = COMMANDS.has(error.command) ? error.command : 'reply';
  const code = Number.isInteger(error.code) && error.code >= 400 && error.code <= 599 ? error.code : undefined;
  return ['SMTP', command, code].filter((part) => part !== undefined).join(' ');
}

/** A malformed message or a definitive recipient/data rejection cannot succeed later. */
export function is_permanent_failure(error: unknown): boolean {
  if (error instanceof MailMessageError) return true;
  if (!(error instanceof MailSmtpError) || !error.permanent) return false;
  if (error.code === 530) return false; // the relay wants authentication: fix credentials, then retry
  return error.command === 'RCPT TO' || error.command === 'DATA';
}

/** Consumer side of the mail queue. Runs in its own process, never inside the HTTP server. */
@Injectable()
export class MailWorkerService implements OnModuleDestroy {
  private readonly logger = new Logger(MailWorkerService.name);
  private readonly owner = new_uuid_v7();
  private timer?: ReturnType<typeof setTimeout>;
  private in_flight?: Promise<unknown>;
  private stopped = true;

  constructor(private readonly jobs: MailOutboxRepository, private readonly mailer: Mailer, private readonly sealer: MailSealer) {}

  async process_next(): Promise<MailTickResult> {
    const now = new Date();
    await this.jobs.expire_exhausted(now, MAIL_MAX_ATTEMPTS);
    const job = await this.jobs.claim_next(now, this.owner, new Date(now.getTime() + LEASE_MS), MAIL_MAX_ATTEMPTS);
    if (!job) return 'idle';
    try {
      const { to, subject, text } = this.sealer.open(job.payload, `mail:${job._id}`);
      await this.mailer.send({ to, subject, text, idempotencyKey: job.event_id, retry: false, signal: AbortSignal.timeout(SEND_TIMEOUT_MS) });
    } catch (error) {
      return this.settle_failure(job._id, job.attempts, error);
    }
    // Once SMTP accepted the mail, a lost acknowledgement leaves the lease to expire: a duplicate is the lesser harm.
    await this.jobs.mark_sent(job._id, this.owner, new Date());
    return 'sent';
  }

  private async settle_failure(id: string, attempts: number, error: unknown): Promise<MailTickResult> {
    const dead = attempts >= MAIL_MAX_ATTEMPTS || is_permanent_failure(error);
    const delay = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** attempts);
    const settled = await this.jobs.settle_failure(id, this.owner, {
      status: dead ? 'dead' : 'pending', next_attempt_at: new Date(Date.now() + delay),
    });
    if (settled) this.logger.warn(`Mail job ${dead ? 'marked dead' : 'scheduled for retry'} (${mail_failure_diagnostic(error)}).`);
    else this.logger.warn('A mail attempt failed after its lease changed; queue state was not changed.');
    return dead ? 'dead' : 'retry';
  }

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.schedule(0);
  }

  private schedule(delay: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      this.in_flight = this.process_next()
        .catch(() => this.logger.error('Mail queue processing failed.'))
        .finally(() => this.schedule(POLL_MS));
    }, delay);
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    await this.in_flight;
  }
}
