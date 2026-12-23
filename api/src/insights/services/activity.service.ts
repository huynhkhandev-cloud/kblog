import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { new_uuid_v7 } from '../../platform/id/uuid.v7.util.js';
import { ACTIVITY_RETENTION_DAYS, type ActivityEvent, type ActivityKind, type DayCounts } from '../domain/activity.domain.js';
import { ACTIVITY_COLLECTION } from '../schemas/activity.schema.js';

export const ACTIVITY_MODEL = ACTIVITY_COLLECTION;
const DAY_MS = 86_400_000;

@Injectable()
export class ActivityService {
  private readonly logger = new Logger(ActivityService.name);

  constructor(@InjectModel(ACTIVITY_MODEL) private readonly model: Model<ActivityEvent>) {}

  /** Records one event per kind and subject. Counting must never break the action it counts, so failures are logged and swallowed. */
  async record(kind: ActivityKind, user_id: string, subject_id: string): Promise<void> {
    const now = new Date();
    try {
      await this.model.updateOne({ kind, subject_id }, {
        $setOnInsert: { _id: new_uuid_v7(), kind, user_id, subject_id, created_at: now, expires_at: new Date(now.getTime() + ACTIVITY_RETENTION_DAYS * DAY_MS) },
      }, { upsert: true });
    } catch (error) {
      this.logger.warn(`activity ${kind} not recorded: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  /** Daily UTC counts from `from` to `to` inclusive, zero filled. */
  async daily(from: Date, to: Date): Promise<DayCounts[]> {
    const end = new Date(to.getTime() + DAY_MS);
    const rows = await this.model.aggregate<{ _id: { day: string; kind: ActivityKind }; n: number }>([
      { $match: { kind: { $in: ['signup', 'first_publish', 'comment', 'report'] }, created_at: { $gte: from, $lt: end } } },
      { $group: { _id: { day: { $dateToString: { format: '%Y-%m-%d', date: '$created_at', timezone: 'UTC' } }, kind: '$kind' }, n: { $sum: 1 } } },
    ]);
    const counts = new Map(rows.map((row) => [`${row._id.day}|${row._id.kind}`, row.n]));
    const days: DayCounts[] = [];
    for (let at = from.getTime(); at <= to.getTime(); at += DAY_MS) {
      const day = new Date(at).toISOString().slice(0, 10);
      const n = (kind: ActivityKind) => counts.get(`${day}|${kind}`) ?? 0;
      days.push({ day, signups: n('signup'), first_publications: n('first_publish'), comments: n('comment'), reports: n('report') });
    }
    return days;
  }
}
