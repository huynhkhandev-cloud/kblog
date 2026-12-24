export const AI_ACTION_KINDS = ['post', 'comment', 'reply', 'like', 'scan'] as const;
export type AiActionKind = (typeof AI_ACTION_KINDS)[number];

/** One thing the AI writer did (or is doing). The unique `(kind, key)` pair keeps it from doing the same thing twice. */
export interface AiAction {
  readonly _id: string;
  readonly kind: AiActionKind;
  readonly key: string;
  readonly at: Date;
}

/** Actions are kept this long, which also bounds how far back "already done" is remembered. */
export const AI_ACTION_RETENTION_DAYS = 90;
