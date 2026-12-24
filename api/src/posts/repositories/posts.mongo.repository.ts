import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { rethrow_duplicate } from '../../identity/stores/mongo/mongo.duplicate.util.js';
import type { CopyChange, Post, PostStatus } from '../domain/post.domain.js';
import { POSTS_COLLECTION } from '../schemas/post.schema.js';
import { PostsRepository, type FeedFilter, type OwnPostFilter, type PublicPostFilter, type ReleaseInput, type StaffPostFilter } from './posts.repository.js';
import { search_patterns } from './search.pattern.util.js';

export const POSTS_MODEL = POSTS_COLLECTION;

const WRITABLE: readonly PostStatus[] = ['draft', 'published', 'archived'];
const after_cursor = (field: string, before?: { t: Date; i: string }) =>
  before ? { $or: [{ [field]: { $lt: before.t } }, { [field]: before.t, _id: { $lt: before.i } }] } : {};

@Injectable()
export class PostsMongoRepository extends PostsRepository {
  constructor(@InjectModel(POSTS_MODEL) private readonly model: Model<Post>) {
    super();
  }

  async insert(post: Post): Promise<void> {
    await this.model.create(post);
  }

  async find_by_id(id: string): Promise<Post | null> {
    return (await this.model.findById(id).lean()) as Post | null;
  }

  async find_by_slug(slug: string): Promise<Post | null> {
    return (await this.model.findOne({ slug, status: 'published', live: { $exists: true } }).lean()) as Post | null;
  }

  async find_own(filter: OwnPostFilter): Promise<readonly Post[]> {
    const query: Record<string, unknown> = { author_id: filter.author_id, status: filter.status ?? { $ne: 'deleted' }, ...after_cursor('updated_at', filter.before) };
    return (await this.model.find(query).sort({ updated_at: -1, _id: -1 }).limit(filter.limit + 1).lean()) as Post[];
  }

  count_by_term(kind: 'category' | 'tag', term_id: string): Promise<number> {
    const field = kind === 'category' ? 'category_id' : 'tag_ids';
    return this.model.countDocuments({ $or: [{ [`live.${field}`]: term_id }, { [`working.${field}`]: term_id }] }).exec();
  }

  async find_public(filter: PublicPostFilter): Promise<readonly Post[]> {
    const query: Record<string, unknown> = {
      status: 'published', live: { $exists: true },
      // Every typed word must appear somewhere in the title or the body, as a whole word or a part of one.
      ...(filter.q && { $and: search_patterns(filter.q).map((pattern) => ({ $or: [{ 'live.title': pattern }, { 'live.plain_text': pattern }] })) }),
      ...(filter.author_id && { author_id: filter.author_id }),
      ...(filter.category_id && { 'live.category_id': filter.category_id }),
      ...(filter.tag_id && { 'live.tag_ids': filter.tag_id }),
      ...after_cursor('published_at', filter.before),
    };
    return (await this.model.find(query).sort({ published_at: -1, _id: -1 }).limit(filter.limit + 1).maxTimeMS(2000).lean()) as Post[];
  }

  async find_feed(filter: FeedFilter): Promise<readonly Post[]> {
    const follows = [
      ...(filter.author_ids.length > 0 ? [{ author_id: { $in: [...filter.author_ids] } }] : []),
      ...(filter.tag_ids.length > 0 ? [{ 'live.tag_ids': { $in: [...filter.tag_ids] } }] : []),
    ];
    if (follows.length === 0) return [];
    const query: Record<string, unknown> = { status: 'published', live: { $exists: true }, $and: [{ $or: follows }, after_cursor('published_at', filter.before)] };
    return (await this.model.find(query).sort({ published_at: -1, _id: -1 }).limit(filter.limit + 1).lean()) as Post[];
  }

  async feed_dates(filter: { readonly author_ids: readonly string[]; readonly tag_ids: readonly string[]; readonly since: Date }): Promise<readonly Date[]> {
    const follows = [{ author_id: { $in: [...filter.author_ids] } }, { 'live.tag_ids': { $in: [...filter.tag_ids] } }];
    const query: Record<string, unknown> = { status: 'published', published_at: { $gte: filter.since }, $or: follows };
    const rows = (await this.model.find(query, { published_at: 1 }).limit(1000).lean()) as Pick<Post, 'published_at'>[];
    return rows.flatMap((row) => row.published_at ?? []);
  }

  async published_author_ids(): Promise<readonly string[]> {
    return (await this.model.distinct('author_id', { status: 'published' })) as string[];
  }

  async find_published_by_ids(ids: readonly string[]): Promise<readonly Post[]> {
    const rows = (await this.model.find({ _id: { $in: [...ids] }, status: 'published', live: { $exists: true } }).lean()) as Post[];
    const by_id = new Map(rows.map((row) => [row._id, row]));
    return ids.flatMap((id) => by_id.get(id) ?? []);
  }

  async find_staff(filter: StaffPostFilter): Promise<readonly Post[]> {
    const query: Record<string, unknown> = { status: filter.status, live: { $exists: true }, ...after_cursor('updated_at', filter.before) };
    return (await this.model.find(query).sort({ updated_at: -1, _id: -1 }).limit(filter.limit + 1).lean()) as Post[];
  }

  async staff_transition(id: string, version: number, from: PostStatus, to: PostStatus): Promise<Post | null> {
    return (await this.model.findOneAndUpdate(
      { _id: id, version, status: from }, { $set: { status: to, updated_at: new Date() }, $inc: { version: 1 } }, { returnDocument: 'after' },
    ).lean()) as Post | null;
  }

  async save_working(id: string, author_id: string, version: number, change: CopyChange): Promise<Post | null> {
    const set: Record<string, unknown> = { updated_at: new Date() };
    const unset: Record<string, 1> = {};
    if (change.title !== undefined) set['working.title'] = change.title;
    if (change.markdown !== undefined) set['working.markdown'] = change.markdown;
    if (change.tag_ids !== undefined) set['working.tag_ids'] = [...change.tag_ids];
    if (change.category_id === null) unset['working.category_id'] = 1;
    else if (change.category_id !== undefined) set['working.category_id'] = change.category_id;
    if (change.cover_id === null) { unset['working.cover_id'] = 1; unset['working.cover_alt'] = 1; }
    else if (change.cover_id !== undefined) set['working.cover_id'] = change.cover_id;
    if (change.cover_alt !== undefined && change.cover_id !== null) set['working.cover_alt'] = change.cover_alt;
    if (change.ai_assisted) set['working.ai_assisted'] = true;
    return (await this.model.findOneAndUpdate(
      { _id: id, author_id, version, status: { $in: WRITABLE } },
      { $set: set, ...(Object.keys(unset).length > 0 && { $unset: unset }), $inc: { version: 1 } },
      { returnDocument: 'after' },
    ).lean()) as Post | null;
  }

  async release(input: ReleaseInput): Promise<Post | null> {
    const now = new Date();
    try {
      return (await this.model.findOneAndUpdate(
        { _id: input.id, author_id: input.author_id, version: input.version, status: { $in: WRITABLE } },
        [{ $set: {
          // $literal: a title or text that starts with "$" must not be read as a field path.
          live: { $literal: input.live }, status: 'published', live_updated_at: now, updated_at: now,
          published_at: { $ifNull: ['$published_at', now] },
          ...(input.slug && { slug: { $ifNull: ['$slug', { $literal: input.slug }] } }),
          version: { $add: ['$version', 1] },
        } }],
        { returnDocument: 'after', updatePipeline: true },
      ).lean()) as Post | null;
    } catch (error) {
      rethrow_duplicate(error, { slug: 'slug' });
    }
  }

  async set_status(id: string, author_id: string, version: number, from: readonly PostStatus[], to: PostStatus): Promise<Post | null> {
    return (await this.model.findOneAndUpdate(
      { _id: id, author_id, version, status: { $in: [...from] } },
      { $set: { status: to, updated_at: new Date() }, $inc: { version: 1 } }, { returnDocument: 'after' },
    ).lean()) as Post | null;
  }

  async adjust_counter(id: string, field: 'like_count' | 'comment_count', delta: 1 | -1): Promise<void> {
    await this.model.updateOne(
      { _id: id, ...(delta < 0 && { [field]: { $gt: 0 } }) }, { $inc: { [field]: delta, engagement_revision: 1 } },
    );
  }

  async tombstone(id: string, author_id: string, version: number): Promise<boolean> {
    const now = new Date();
    const result = await this.model.updateOne(
      { _id: id, author_id, version, status: { $in: WRITABLE } },
      { $set: { status: 'deleted', deleted_at: now, updated_at: now }, $inc: { version: 1 } },
    );
    return result.modifiedCount === 1;
  }
}
