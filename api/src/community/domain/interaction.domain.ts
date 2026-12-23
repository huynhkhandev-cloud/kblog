export const INTERACTION_KINDS = ['like', 'bookmark'] as const;
export type InteractionKind = (typeof INTERACTION_KINDS)[number];

/** Membership is presence: the row exists or it does not. */
export interface Interaction {
  readonly _id: string;
  readonly user_id: string;
  readonly post_id: string;
  readonly kind: InteractionKind;
  readonly created_at: Date;
}
