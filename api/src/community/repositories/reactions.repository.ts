import type { CommentReaction, ReactionKind } from '../domain/reaction.domain.js';

export interface ReactionCount { readonly comment_id: string; readonly kind: ReactionKind; readonly count: number }

export abstract class ReactionsRepository {
  /** Sets the person's reaction, replacing any earlier one on the same comment. */
  abstract put(reaction: CommentReaction): Promise<void>;
  abstract remove(comment_id: string, user_id: string): Promise<void>;
  abstract count(comment_ids: readonly string[]): Promise<readonly ReactionCount[]>;
  abstract find_mine(user_id: string, post_id: string): Promise<readonly CommentReaction[]>;
}
