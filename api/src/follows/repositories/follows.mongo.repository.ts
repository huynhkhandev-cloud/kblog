import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { MAX_FOLLOWS, type Follow, type FollowKind } from '../domain/follow.domain.js';
import { FOLLOWS_COLLECTION } from '../schemas/follow.schema.js';
import { FollowsRepository, type FollowFilter } from './follows.repository.js';

export const FOLLOWS_MODEL = FOLLOWS_COLLECTION;

@Injectable()
export class FollowsMongoRepository extends FollowsRepository {
  constructor(@InjectModel(FOLLOWS_MODEL) private readonly model: Model<Follow>) {
    super();
  }

  async add(follow: Follow): Promise<boolean> {
    const result = await this.model.updateOne(
      { user_id: follow.user_id, kind: follow.kind, target_id: follow.target_id }, { $setOnInsert: follow }, { upsert: true },
    );
    return result.upsertedCount === 1;
  }

  async remove(user_id: string, kind: FollowKind, target_id: string): Promise<boolean> {
    return (await this.model.deleteOne({ user_id, kind, target_id })).deletedCount === 1;
  }

  async has(user_id: string, kind: FollowKind, target_id: string): Promise<boolean> {
    return (await this.model.exists({ user_id, kind, target_id })) !== null;
  }

  async list(filter: FollowFilter): Promise<readonly Follow[]> {
    const before = filter.before;
    const query: Record<string, unknown> = {
      user_id: filter.user_id,
      ...(before && { $or: [{ created_at: { $lt: before.t } }, { created_at: before.t, _id: { $lt: before.i } }] }),
    };
    return (await this.model.find(query).sort({ created_at: -1, _id: -1 }).limit(filter.limit + 1).lean()) as Follow[];
  }

  count_followers(kind: FollowKind, target_id: string): Promise<number> {
    return this.model.countDocuments({ kind, target_id }).exec();
  }

  async follower_counts(author_ids: readonly string[]): Promise<ReadonlyMap<string, number>> {
    const rows = await this.model.aggregate<{ _id: string; n: number }>([
      { $match: { kind: 'author', target_id: { $in: [...author_ids] } } }, { $group: { _id: '$target_id', n: { $sum: 1 } } },
    ]);
    return new Map(rows.map((row) => [row._id, row.n]));
  }

  async all_for(user_id: string): Promise<readonly Follow[]> {
    return (await this.model.find({ user_id }).limit(MAX_FOLLOWS).lean()) as Follow[];
  }
}
