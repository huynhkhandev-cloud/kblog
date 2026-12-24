import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { Comment } from '../domain/comment.domain.js';
import { COMMENTS_COLLECTION } from '../schemas/comment.schema.js';
import { CommentsRepository, type PublicCommentFilter, type QueueFilter } from './comments.repository.js';

export const COMMENTS_MODEL = COMMENTS_COLLECTION;

@Injectable()
export class CommentsMongoRepository extends CommentsRepository {
  constructor(@InjectModel(COMMENTS_MODEL) private readonly model: Model<Comment>) {
    super();
  }

  async insert(comment: Comment): Promise<void> {
    await this.model.create(comment);
  }

  async find_by_id(id: string): Promise<Comment | null> {
    return (await this.model.findById(id).lean()) as Comment | null;
  }

  async find_roots(filter: PublicCommentFilter): Promise<readonly Comment[]> {
    const before = filter.before;
    const query: Record<string, unknown> = {
      post_id: filter.post_id, status: { $in: ['visible', 'deleted'] }, parent_id: { $exists: false },
      ...(before && { $or: [{ created_at: { $lt: before.t } }, { created_at: before.t, _id: { $lt: before.i } }] }),
    };
    return (await this.model.find(query).sort({ created_at: -1, _id: -1 }).limit(filter.limit + 1).lean()) as Comment[];
  }

  async find_replies(parent_ids: readonly string[]): Promise<readonly Comment[]> {
    if (parent_ids.length === 0) return [];
    return (await this.model.find({ parent_id: { $in: [...parent_ids] }, status: 'visible' }).sort({ created_at: 1, _id: 1 }).limit(500).lean()) as Comment[];
  }

  async find_visible(filter: PublicCommentFilter): Promise<readonly Comment[]> {
    const before = filter.before;
    const query: Record<string, unknown> = {
      post_id: filter.post_id, status: 'visible',
      ...(before && { $or: [{ created_at: { $lt: before.t } }, { created_at: before.t, _id: { $lt: before.i } }] }),
    };
    return (await this.model.find(query).sort({ created_at: -1, _id: -1 }).limit(filter.limit + 1).lean()) as Comment[];
  }

  async find_queue(filter: QueueFilter): Promise<readonly Comment[]> {
    const before = filter.before;
    const query: Record<string, unknown> = {
      status: filter.status,
      ...(before && { $or: [{ created_at: { $lt: before.t } }, { created_at: before.t, _id: { $lt: before.i } }] }),
    };
    return (await this.model.find(query).sort({ created_at: -1, _id: -1 }).limit(filter.limit + 1).lean()) as Comment[];
  }

  async staff_transition(id: string, version: number, from: readonly Comment['status'][], to: Comment['status']): Promise<Comment | null> {
    return (await this.model.findOneAndUpdate(
      { _id: id, version, status: { $in: [...from] } }, { $set: { status: to, updated_at: new Date() }, $inc: { version: 1 } }, { returnDocument: 'before' },
    ).lean()) as Comment | null;
  }

  async delete_own(id: string, author_id: string, version: number): Promise<Comment | null> {
    const now = new Date();
    // `returnDocument: 'before'` reports the status the comment had, so the caller knows whether to lower the count.
    return (await this.model.findOneAndUpdate(
      { _id: id, author_id, version, status: { $ne: 'deleted' } },
      { $set: { status: 'deleted', deleted_at: now, updated_at: now }, $unset: { body: 1 }, $inc: { version: 1 } },
      { returnDocument: 'before' },
    ).lean()) as Comment | null;
  }
}
