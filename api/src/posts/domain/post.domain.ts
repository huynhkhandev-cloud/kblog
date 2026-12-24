export const POST_STATUSES = ['draft', 'published', 'archived', 'hidden', 'deleted'] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

export const MAX_TAGS = 5;
export const MAX_MARKDOWN_LENGTH = 100_000;
export const RENDERER_VERSION = 2;

/** The author's working version. Only the author sees it. */
export interface Copy {
  readonly title: string;
  readonly markdown: string;
  readonly category_id?: string;
  readonly tag_ids: readonly string[];
  readonly cover_id?: string;
  readonly cover_alt?: string;
  /** Set once the AI assistant has written or rewritten part of the post; it is then credited as co-author. */
  readonly ai_assisted?: boolean;
}

/** The released version readers see. */
export interface Snapshot {
  readonly title: string;
  readonly category_id: string;
  readonly tag_ids: readonly string[];
  readonly cover_id?: string;
  readonly cover_alt?: string;
  readonly html: string;
  readonly plain_text: string;
  readonly excerpt: string;
  readonly renderer_version: number;
  readonly markdown: string;
  readonly ai_assisted?: boolean;
}

export interface Post {
  readonly _id: string;
  readonly author_id: string;
  readonly slug?: string;
  readonly status: PostStatus;
  readonly working?: Copy;
  readonly live?: Snapshot;
  readonly published_at?: Date;
  readonly live_updated_at?: Date;
  readonly deleted_at?: Date;
  readonly version: number;
  readonly like_count: number;
  readonly comment_count: number;
  readonly engagement_revision: number;
  readonly created_at: Date;
  readonly updated_at: Date;
}

/** Fields an owner save may change. `null` clears an optional field. */
export interface CopyChange {
  readonly title?: string;
  readonly markdown?: string;
  readonly category_id?: string | null;
  readonly tag_ids?: readonly string[];
  readonly cover_id?: string | null;
  readonly cover_alt?: string;
  readonly ai_assisted?: true;
}
