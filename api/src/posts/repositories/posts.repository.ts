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

export abstract class PostsRepository {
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
