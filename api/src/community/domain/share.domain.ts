export const MAX_SHARE_NOTE = 500;

/** A published post put on someone's own page, with an optional few words of theirs. */
export interface Share {
  readonly _id: string;
  readonly user_id: string;
  readonly post_id: string;
  readonly note?: string;
  readonly created_at: Date;
}
