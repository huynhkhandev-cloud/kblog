import type { CopyChange, Post, PostStatus, Snapshot } from '../domain/post.domain.js';

export interface OwnPostFilter {
  readonly author_id: string;
  readonly status?: PostStatus;
  readonly before?: { readonly t: Date; readonly i: string };
  readonly limit: number;
}

export interface PublicPostFilter {
  readonly q?: string;
  readonly author_id?: string;
  readonly category_id?: string;
  readonly tag_id?: string;
  readonly before?: { readonly t: Date; readonly i: string };
  readonly limit: number;
}

export interface ReleaseInput {
  readonly id: string;
  readonly author_id: string;
  readonly version: number;
  readonly live: Snapshot;
  readonly slug?: string;
}

export interface StaffPostFilter {
  readonly status: 'published' | 'archived' | 'hidden';
  readonly before?: { readonly t: Date; readonly i: string };
  readonly limit: number;
}

export interface FeedFilter {
  readonly author_ids: readonly string[];
  readonly tag_ids: readonly string[];
  readonly before?: { readonly t: Date; readonly i: string };
  readonly limit: number;
}

export abstract class PostsRepository {
  /** Published posts by any followed author or carrying any followed tag, once each. */
  abstract find_feed(filter: FeedFilter): Promise<readonly Post[]>;
  /** When followed writing was published since a date, for counting what is new. */
  abstract feed_dates(filter: { readonly author_ids: readonly string[]; readonly tag_ids: readonly string[]; readonly since: Date }): Promise<readonly Date[]>;
  abstract published_author_ids(): Promise<readonly string[]>;
  /** Published posts among `ids`, in the order given. */
  abstract find_published_by_ids(ids: readonly string[]): Promise<readonly Post[]>;
  /** Posts that carry a category or tag, live or in the working copy, whatever their status. */
  abstract count_by_term(kind: 'category' | 'tag', term_id: string): Promise<number>;
  abstract find_staff(filter: StaffPostFilter): Promise<readonly Post[]>;
  /** Staff transition at a version, independent of the author. */
  abstract staff_transition(id: string, version: number, from: PostStatus, to: PostStatus): Promise<Post | null>;
  abstract insert(post: Post): Promise<void>;
  abstract find_by_id(id: string): Promise<Post | null>;
  abstract find_by_slug(slug: string): Promise<Post | null>;
  abstract find_own(filter: OwnPostFilter): Promise<readonly Post[]>;
  abstract find_public(filter: PublicPostFilter): Promise<readonly Post[]>;
  /** Merges the change into `working` when the author and `version` match and the post is writable. */
  abstract save_working(id: string, author_id: string, version: number, change: CopyChange): Promise<Post | null>;
  /** Releases a snapshot. Throws `DuplicateKeyError('slug')` when the candidate slug is taken. */
  abstract release(input: ReleaseInput): Promise<Post | null>;
  abstract set_status(id: string, author_id: string, version: number, from: readonly PostStatus[], to: PostStatus): Promise<Post | null>;
  /** Adjusts a denormalized counter. Never lets it go below zero. */
  abstract adjust_counter(id: string, field: 'like_count' | 'comment_count', delta: 1 | -1): Promise<void>;
  abstract tombstone(id: string, author_id: string, version: number): Promise<boolean>;
}
