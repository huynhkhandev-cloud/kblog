import type { Follow, FollowKind } from '../domain/follow.domain.js';

export interface FollowFilter {
  readonly user_id: string;
  readonly before?: { readonly t: Date; readonly i: string };
  readonly limit: number;
}

export abstract class FollowsRepository {
  /** Returns true only when the edge was newly created. */
  abstract add(follow: Follow): Promise<boolean>;
  /** Returns true only when an edge was actually removed. */
  abstract remove(user_id: string, kind: FollowKind, target_id: string): Promise<boolean>;
  abstract has(user_id: string, kind: FollowKind, target_id: string): Promise<boolean>;
  abstract list(filter: FollowFilter): Promise<readonly Follow[]>;
  /** How many members follow each of these writers. Writers nobody follows are absent. */
  abstract count_followers(kind: FollowKind, target_id: string): Promise<number>;
  abstract follower_counts(author_ids: readonly string[]): Promise<ReadonlyMap<string, number>>;
  /** Every follow of a user, for building the feed query. */
  abstract all_for(user_id: string): Promise<readonly Follow[]>;
}
