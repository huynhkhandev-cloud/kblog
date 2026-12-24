import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { Share } from '../domain/share.domain.js';
import { SHARES_COLLECTION } from '../schemas/share.schema.js';
import { SharesRepository, type ShareFilter } from './shares.repository.js';

export const SHARES_MODEL = SHARES_COLLECTION;

@Injectable()
export class SharesMongoRepository extends SharesRepository {
  constructor(@InjectModel(SHARES_MODEL) private readonly model: Model<Share>) {
    super();
  }

  async put(share: Share): Promise<void> {
    const { _id, user_id, post_id, note, created_at } = share;
    await this.model.updateOne(
      { user_id, post_id },
      { $set: { created_at, ...(note && { note }) }, ...(!note && { $unset: { note: 1 } }), $setOnInsert: { _id, user_id, post_id } },
      { upsert: true },
    );
  }

  async remove(user_id: string, post_id: string): Promise<void> {
    await this.model.deleteOne({ user_id, post_id });
  }

  async find_by_user(filter: ShareFilter): Promise<readonly Share[]> {
    const before = filter.before;
    const query: Record<string, unknown> = {
      user_id: filter.user_id,
      ...(before && { $or: [{ created_at: { $lt: before.t } }, { created_at: before.t, _id: { $lt: before.i } }] }),
    };
    return (await this.model.find(query).sort({ created_at: -1, _id: -1 }).limit(filter.limit + 1).lean()) as Share[];
  }
}
