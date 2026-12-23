import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { Schema, type Model } from 'mongoose';

export const RATE_LIMITS_COLLECTION = 'rate_limits';

export interface RateLimitRow {
  readonly _id: string;
  readonly hits: number;
  readonly expires_at: Date;
}

export const rate_limit_schema = new Schema({
  _id: { type: String, required: true },
  hits: { type: Number, required: true },
  expires_at: { type: Date, required: true },
}, { collection: RATE_LIMITS_COLLECTION, versionKey: false, timestamps: false });

rate_limit_schema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

/** Shared by every API replica. A fixed window anchored at the first hit; a failed store answers 503 rather than letting traffic through unmetered. */
@Injectable()
export class MongoRateLimitStore implements ThrottlerStorage {
  private readonly logger = new Logger(MongoRateLimitStore.name);

  constructor(@InjectModel(RATE_LIMITS_COLLECTION) private readonly model: Model<RateLimitRow>) {}

  async increment(key: string, ttl: number, limit: number, _block_duration: number, throttler_name: string) {
    const now = new Date();
    const fresh_until = new Date(now.getTime() + ttl);
    try {
      const row = await this.model.findOneAndUpdate(
        { _id: `${throttler_name}:${key}` },
        [{ $set: {
          hits: { $cond: [{ $gt: ['$expires_at', now] }, { $add: [{ $ifNull: ['$hits', 0] }, 1] }, 1] },
          expires_at: { $cond: [{ $gt: ['$expires_at', now] }, '$expires_at', fresh_until] },
        } }],
        { upsert: true, returnDocument: 'after', updatePipeline: true },
      ).lean();
      const time_to_expire = Math.max(1, Math.ceil((row.expires_at.getTime() - now.getTime()) / 1000));
      return { totalHits: row.hits, timeToExpire: time_to_expire, isBlocked: row.hits > limit, timeToBlockExpire: row.hits > limit ? time_to_expire : 0 };
    } catch (error) {
      this.logger.error(`Rate limit store failed: ${error instanceof Error ? error.message : 'unknown error'}`);
      throw new ServiceUnavailableException({ code: 'UNAVAILABLE', message: 'Rate limiting is temporarily unavailable.' });
    }
  }
}
