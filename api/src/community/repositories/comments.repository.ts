import type { Comment } from '../domain/comment.domain.js';

export interface PublicCommentFilter {
  readonly post_id: string;
  readonly before?: { readonly t: Date; readonly i: string };
  readonly limit: number;
}

export interface QueueFilter {
  readonly status: 'visible' | 'pending' | 'hidden';
  readonly before?: { readonly t: Date; readonly i: string };
  readonly limit: number;
}

export abstract class CommentsRepository {
  abstract find_queue(filter: QueueFilter): Promise<readonly Comment[]>;
  /** Moves a comment between moderation states at a version. Returns the comment as it was before. */
  abstract staff_transition(id: string, version: number, from: readonly Comment['status'][], to: Comment['status']): Promise<Comment | null>;
  abstract insert(comment: Comment): Promise<void>;
  abstract find_by_id(id: string): Promise<Comment | null>;
  abstract find_visible(filter: PublicCommentFilter): Promise<readonly Comment[]>;
  /** Terminal author delete: clears the body. Returns the prior status, or null when nothing matched. */
  abstract delete_own(id: string, author_id: string, version: number): Promise<Comment | null>;
}
