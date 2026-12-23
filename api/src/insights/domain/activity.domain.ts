export const ACTIVITY_KINDS = ['signup', 'login', 'first_publish', 'comment', 'report', 'bookmark', 'follow'] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

export const ACTIVITY_RETENTION_DAYS = 90;
export const MAX_ANALYTICS_DAYS = 31;

export interface ActivityEvent {
  readonly _id: string;
  readonly kind: ActivityKind;
  readonly user_id: string;
  /** Affected user, session, post, comment, report or edge. With `kind` it suppresses retry duplicates. */
  readonly subject_id: string;
  readonly created_at: Date;
  readonly expires_at: Date;
}

export interface DayCounts {
  readonly day: string;
  readonly signups: number;
  readonly first_publications: number;
  readonly comments: number;
  readonly reports: number;
}
