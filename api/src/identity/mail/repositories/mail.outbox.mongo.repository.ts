import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { MailJob } from '../domain/mail.job.domain.js';
import { MAIL_JOB_COLLECTION, type MailJobDocument } from '../schemas/mail.job.schema.js';
import { MailOutboxRepository, type FailureOutcome } from './mail.outbox.repository.js';

export const MAIL_JOB_MODEL = MAIL_JOB_COLLECTION;

@Injectable()
export class MailOutboxMongoRepository extends MailOutboxRepository {
  constructor(@InjectModel(MAIL_JOB_MODEL) private readonly model: Model<MailJobDocument>) {
    super();
  }

  count_live(now: Date): Promise<number> {
    return this.model.countDocuments({ status: { $in: ['pending', 'processing'] }, purge_at: { $gt: now } }).exec();
  }

  async insert(job: MailJob): Promise<void> {
    await this.model.create(job);
  }

  async claim_next(now: Date, owner: string, lease_until: Date, max_attempts: number): Promise<MailJob | null> {
    return (await this.model.findOneAndUpdate(
      {
        purge_at: { $gt: now }, attempts: { $lt: max_attempts },
        $or: [{ status: 'pending', next_attempt_at: { $lte: now } }, { status: 'processing', lease_until: { $lte: now } }],
      },
      { $set: { status: 'processing', lease_owner: owner, lease_until }, $inc: { attempts: 1 } },
      { sort: { next_attempt_at: 1 }, returnDocument: 'after' },
    ).lean()) as MailJob | null;
  }

  async mark_sent(id: string, owner: string, at: Date): Promise<boolean> {
    const result = await this.model.updateOne(
      { _id: id, status: 'processing', lease_owner: owner },
      { $set: { status: 'sent', sent_at: at }, $unset: { lease_owner: '', lease_until: '' } },
    );
    return result.modifiedCount === 1;
  }

  async settle_failure(id: string, owner: string, outcome: FailureOutcome): Promise<boolean> {
    const result = await this.model.updateOne(
      { _id: id, status: 'processing', lease_owner: owner },
      { $set: { status: outcome.status, next_attempt_at: outcome.next_attempt_at }, $unset: { lease_owner: '', lease_until: '' } },
    );
    return result.modifiedCount === 1;
  }

  async expire_exhausted(now: Date, max_attempts: number): Promise<number> {
    const result = await this.model.updateMany(
      {
        attempts: { $gte: max_attempts }, purge_at: { $gt: now },
        $or: [{ status: 'pending' }, { status: 'processing', lease_until: { $lte: now } }],
      },
      { $set: { status: 'dead' }, $unset: { lease_owner: '', lease_until: '' } },
    );
    return result.modifiedCount;
  }
}
