import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { CommentReaction, ReactionKind } from '../domain/reaction.domain.js';
import { REACTIONS_COLLECTION } from '../schemas/reaction.schema.js';
import { ReactionsRepository, type ReactionCount } from './reactions.repository.js';

export const REACTIONS_MODEL = REACTIONS_COLLECTION;

@Injectable()
export class ReactionsMongoRepository extends ReactionsRepository {
  constructor(@InjectModel(REACTIONS_MODEL) private readonly model: Model<CommentReaction>) {
    super();
  }

  async put(reaction: CommentReaction): Promise<void> {
    const { _id, comment_id, user_id, ...changes } = reaction;
    await this.model.updateOne({ comment_id, user_id }, { $set: changes, $setOnInsert: { _id, comment_id, user_id } }, { upsert: true });
  }

  async remove(comment_id: string, user_id: string): Promise<void> {
    await this.model.deleteOne({ comment_id, user_id });
  }

  async count(comment_ids: readonly string[]): Promise<readonly ReactionCount[]> {
    if (comment_ids.length === 0) return [];
    const rows = await this.model.aggregate<{ _id: { comment_id: string; kind: ReactionKind }; count: number }>([
      { $match: { comment_id: { $in: [...comment_ids] } } },
      { $group: { _id: { comment_id: '$comment_id', kind: '$kind' }, count: { $sum: 1 } } },
    ]);
    return rows.map((row) => ({ comment_id: row._id.comment_id, kind: row._id.kind, count: row.count }));
  }

  async find_mine(user_id: string, post_id: string): Promise<readonly CommentReaction[]> {
    return (await this.model.find({ user_id, post_id }).limit(500).lean()) as CommentReaction[];
  }
}
