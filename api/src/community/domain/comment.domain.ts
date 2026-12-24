export const COMMENT_STATUSES = ['visible', 'pending', 'hidden', 'deleted'] as const;
export type CommentStatus = (typeof COMMENT_STATUSES)[number];

export const MAX_COMMENT_LENGTH = 2000;
/** This many URL-like tokens send a new comment to review. */
export const REVIEW_LINK_THRESHOLD = 3;

export interface Comment {
  readonly _id: string;
  readonly post_id: string;
  readonly author_id: string;
  /** The top comment of the thread this one answers. Threads are one level deep. */
  readonly parent_id?: string;
  readonly body?: string;
  readonly status: CommentStatus;
  readonly version: number;
  readonly created_at: Date;
  readonly updated_at: Date;
  readonly deleted_at?: Date;
}

const URL_LIKE = /(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|dev|app|vn|ru|xyz|info|biz|co|me|ly|gl)\b\S*/gi;

/** Initial moderation state for a new comment. */
export function initial_comment_status(body: string): 'visible' | 'pending' {
  return (body.match(URL_LIKE)?.length ?? 0) >= REVIEW_LINK_THRESHOLD ? 'pending' : 'visible';
}
