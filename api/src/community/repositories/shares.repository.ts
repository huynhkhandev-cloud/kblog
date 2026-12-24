import type { Share } from '../domain/share.domain.js';

export interface ShareFilter {
  readonly user_id: string;
  readonly before?: { readonly t: Date; readonly i: string };
  readonly limit: number;
}

export abstract class SharesRepository {
  /** One share per person and post: sharing again moves it to the top with the new note. */
  abstract put(share: Share): Promise<void>;
  abstract remove(user_id: string, post_id: string): Promise<void>;
  abstract find_by_user(filter: ShareFilter): Promise<readonly Share[]>;
}
