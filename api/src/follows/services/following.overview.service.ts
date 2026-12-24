import { Injectable } from '@nestjs/common';
import { UsersService } from '../../identity/users/services/users.service.js';
import { PostsRepository } from '../../posts/repositories/posts.repository.js';
import { TermsRepository } from '../../taxonomy/repositories/terms.repository.js';
import { FollowsRepository } from '../repositories/follows.repository.js';

const DAYS = 14;
const WEEK = 7;
const DAY_MS = 86_400_000;
const SUGGESTIONS = 4;

export interface SuggestedWriter {
  readonly id: string;
  readonly handle: string;
  readonly display_name: string;
  readonly is_ai?: true;
  readonly followers: number;
}

export interface FollowingOverview {
  readonly author_ids: readonly string[];
  readonly tags: readonly { id: string; name: string }[];
  readonly following_count: number;
  readonly followers_count: number;
  readonly new_this_week: number;
  /** New articles from what is followed, per day, oldest first. */
  readonly daily: readonly number[];
  readonly suggestions: readonly SuggestedWriter[];
}

/** What the Following page shows around the feed. */
@Injectable()
export class FollowingOverviewService {
  constructor(
    private readonly follows: FollowsRepository, private readonly posts: PostsRepository,
    private readonly users: UsersService, private readonly terms: TermsRepository,
  ) {}

  async overview(user_id: string, now = new Date()): Promise<FollowingOverview> {
    const all = await this.follows.all_for(user_id);
    const author_ids = all.filter((f) => f.kind === 'author').map((f) => f.target_id);
    const tag_ids = all.filter((f) => f.kind === 'tag').map((f) => f.target_id);
    const since = new Date(now.getTime() - DAYS * DAY_MS);
    const [dates, tags, mine, suggestions] = await Promise.all([
      this.posts.feed_dates({ author_ids, tag_ids, since }),
      Promise.all(tag_ids.map(async (id) => ({ id, name: (await this.terms.find_by_id(id))?.name }))),
      this.follows.follower_counts([user_id]),
      this.suggest(new Set([user_id, ...author_ids])),
    ]);
    const daily = Array.from({ length: DAYS }, () => 0);
    for (const date of dates) {
      const age = Math.floor((now.getTime() - date.getTime()) / DAY_MS);
      if (age >= 0 && age < DAYS) daily[DAYS - 1 - age]! += 1;
    }
    return {
      author_ids, tags: tags.flatMap((tag) => (tag.name ? [{ id: tag.id, name: tag.name }] : [])),
      following_count: all.length, followers_count: mine.get(user_id) ?? 0,
      new_this_week: daily.slice(-WEEK).reduce((sum, n) => sum + n, 0), daily, suggestions,
    };
  }

  /** Writers with something published, not yet followed, most followed first. */
  private async suggest(skip: ReadonlySet<string>): Promise<SuggestedWriter[]> {
    const ids = (await this.posts.published_author_ids()).filter((id) => !skip.has(id));
    const counts = await this.follows.follower_counts(ids);
    const ranked = [...ids].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0));
    const writers: SuggestedWriter[] = [];
    for (const id of ranked) {
      const user = await this.users.find_by_id(id);
      if (user?.status !== 'active') continue;
      writers.push({ id, handle: user.handle, display_name: user.display_name, ...(user.is_ai && { is_ai: true as const }), followers: counts.get(id) ?? 0 });
      if (writers.length === SUGGESTIONS) break;
    }
    return writers;
  }
}
