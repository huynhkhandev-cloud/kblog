export const REACTION_KINDS = ['like', 'love', 'haha', 'wow', 'sad', 'angry'] as const;
export type ReactionKind = (typeof REACTION_KINDS)[number];

/** One person's one feeling about one comment. */
export interface CommentReaction {
  readonly _id: string;
  readonly comment_id: string;
  readonly post_id: string;
  readonly user_id: string;
  readonly kind: ReactionKind;
  readonly created_at: Date;
}
