export const FOLLOW_KINDS = ['author', 'tag'] as const;
export type FollowKind = (typeof FOLLOW_KINDS)[number];
export const MAX_FOLLOWS = 500;

export interface Follow {
  readonly _id: string;
  readonly user_id: string;
  readonly kind: FollowKind;
  readonly target_id: string;
  readonly created_at: Date;
}
