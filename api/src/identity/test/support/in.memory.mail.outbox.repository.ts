import type { MailJob } from '../../mail/domain/mail.job.domain.js';
import { MailOutboxRepository, type FailureOutcome } from '../../mail/repositories/mail.outbox.repository.js';

export class InMemoryMailOutboxRepository extends MailOutboxRepository {
  private rows = new Map<string, MailJob>();

  get all(): readonly MailJob[] {
    return [...this.rows.values()];
  }

  private replace(id: string, patch: Partial<MailJob>, drop: readonly (keyof MailJob)[] = []): void {
    const next: Record<string, unknown> = { ...this.rows.get(id)!, ...patch };
    for (const key of drop) delete next[key];
    this.rows.set(id, next as unknown as MailJob);
  }

  async count_live(now: Date): Promise<number> {
    return this.all.filter((job) => (job.status === 'pending' || job.status === 'processing') && job.purge_at > now).length;
  }

  async insert(job: MailJob): Promise<void> {
    this.rows.set(job._id, job);
  }

  async claim_next(now: Date, owner: string, lease_until: Date, max_attempts: number): Promise<MailJob | null> {
    const due = this.all
      .filter((job) => job.purge_at > now && job.attempts < max_attempts && (
        (job.status === 'pending' && job.next_attempt_at <= now)
        || (job.status === 'processing' && job.lease_until !== undefined && job.lease_until <= now)))
      .sort((a, b) => a.next_attempt_at.getTime() - b.next_attempt_at.getTime())[0];
    if (!due) return null;
    this.replace(due._id, { status: 'processing', lease_owner: owner, lease_until, attempts: due.attempts + 1 });
    return this.rows.get(due._id)!;
  }

  private holds_lease(id: string, owner: string): boolean {
    const job = this.rows.get(id);
    return job?.status === 'processing' && job.lease_owner === owner;
  }

  async mark_sent(id: string, owner: string, at: Date): Promise<boolean> {
    if (!this.holds_lease(id, owner)) return false;
    this.replace(id, { status: 'sent', sent_at: at }, ['lease_owner', 'lease_until']);
    return true;
  }

  async settle_failure(id: string, owner: string, outcome: FailureOutcome): Promise<boolean> {
    if (!this.holds_lease(id, owner)) return false;
    this.replace(id, { status: outcome.status, next_attempt_at: outcome.next_attempt_at }, ['lease_owner', 'lease_until']);
    return true;
  }

  async expire_exhausted(now: Date, max_attempts: number): Promise<number> {
    const stale = this.all.filter((job) => job.attempts >= max_attempts && job.purge_at > now
      && (job.status === 'pending' || (job.status === 'processing' && job.lease_until !== undefined && job.lease_until <= now)));
    for (const job of stale) this.replace(job._id, { status: 'dead' }, ['lease_owner', 'lease_until']);
    return stale.length;
  }
}
