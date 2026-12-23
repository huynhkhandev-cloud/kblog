import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { new_uuid_v7 } from '../../../platform/id/uuid.v7.util.js';
import type { MailJob } from '../domain/mail.job.domain.js';
import { MailOutboxRepository } from '../repositories/mail.outbox.repository.js';
import { MailSealer } from './mail.sealer.js';

export const MAIL_QUEUE_MAX = 10_000;
export const MAIL_RETENTION_DAYS = 7;
const DAY_MS = 86_400_000;

/** Producer side of the mail queue. Delivery happens in `MailWorkerService`, never in a request. */
@Injectable()
export class MailOutboxService {
  constructor(private readonly jobs: MailOutboxRepository, private readonly sealer: MailSealer) {}

  /** A security notice about an account (a factor or provider changed). */
  notify(to: string, subject: string, text: string): Promise<void> {
    return this.enqueue('security_notification', to, subject, text);
  }

  /** A mail that carries a single-use link, such as verification or password reset. */
  send_action(type: string, to: string, subject: string, text: string): Promise<void> {
    return this.enqueue(type, to, subject, text);
  }

  private async enqueue(type: string, to: string, subject: string, text: string): Promise<void> {
    const now = new Date();
    if ((await this.jobs.count_live(now)) >= MAIL_QUEUE_MAX) {
      throw new ServiceUnavailableException({ code: 'mail_queue_full', message: 'The service is busy. Try again later.' });
    }
    const id = new_uuid_v7();
    const job: MailJob = {
      _id: id, event_id: id, type, payload: this.sealer.seal({ to, subject, text }, `mail:${id}`), status: 'pending', attempts: 0,
      next_attempt_at: now, created_at: now, purge_at: new Date(now.getTime() + MAIL_RETENTION_DAYS * DAY_MS),
    };
    await this.jobs.insert(job);
  }
}
