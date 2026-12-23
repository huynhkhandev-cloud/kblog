import type { MailJob } from '../domain/mail.job.domain.js';

export interface FailureOutcome {
  readonly status: 'pending' | 'dead';
  readonly next_attempt_at: Date;
}

/** Persistence port for the mail queue. Every state change is conditional on the lease owner. */
export abstract class MailOutboxRepository {
  /** Pending or processing jobs that have not been purged. */
  abstract count_live(now: Date): Promise<number>;
  abstract insert(job: MailJob): Promise<void>;
  /** Atomically leases the oldest due job (pending and due, or processing with an expired lease). */
  abstract claim_next(now: Date, owner: string, lease_until: Date, max_attempts: number): Promise<MailJob | null>;
  abstract mark_sent(id: string, owner: string, at: Date): Promise<boolean>;
  abstract settle_failure(id: string, owner: string, outcome: FailureOutcome): Promise<boolean>;
  /** Marks jobs that used every attempt without finishing as dead. */
  abstract expire_exhausted(now: Date, max_attempts: number): Promise<number>;
}
