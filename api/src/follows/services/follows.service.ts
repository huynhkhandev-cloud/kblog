import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { UsersService } from '../../identity/users/services/users.service.js';
import { ActivityService } from '../../insights/services/activity.service.js';
import { new_uuid_v7 } from '../../platform/id/uuid.v7.util.js';
import { TermsRepository } from '../../taxonomy/repositories/terms.repository.js';
import type { Follow, FollowKind } from '../domain/follow.domain.js';
import { FollowsRepository, type FollowFilter } from '../repositories/follows.repository.js';

const WRITING_ROLES = ['author', 'editor', 'admin'];
const missing = () => new NotFoundException({ code: 'not_found', message: 'No such writer or tag.' });

export interface FollowLabel {
  readonly follow: Follow;
  readonly label: string;
}

@Injectable()
export class FollowsService {
  constructor(
    private readonly follows: FollowsRepository, private readonly users: UsersService,
    private readonly terms: TermsRepository, private readonly activity: ActivityService,
  ) {}

  /** Idempotent. The 500-edge cap and the counter move together: the counter is reserved first and released if the edge already existed. */
  async follow(user_id: string, kind: FollowKind, target_id: string): Promise<void> {
    await this.check_target(user_id, kind, target_id, true);
    if (await this.follows.has(user_id, kind, target_id)) return;
    if (!(await this.users.adjust_follow_count(user_id, 1))) {
      throw new ConflictException({ code: 'follow_limit', message: 'You can follow at most 500 writers and tags.' });
    }
    const id = new_uuid_v7();
    if (await this.follows.add({ _id: id, user_id, kind, target_id, created_at: new Date() })) await this.activity.record('follow', user_id, id);
    else await this.users.adjust_follow_count(user_id, -1);
  }

  /** Unfollowing stays possible after the target retires. */
  async unfollow(user_id: string, kind: FollowKind, target_id: string): Promise<void> {
    if (await this.follows.remove(user_id, kind, target_id)) await this.users.adjust_follow_count(user_id, -1);
  }

  async is_following(user_id: string, kind: FollowKind, target_id: string): Promise<boolean> {
    await this.check_target(user_id, kind, target_id, false);
    return this.follows.has(user_id, kind, target_id);
  }

  async list(filter: FollowFilter): Promise<{ rows: readonly FollowLabel[]; has_more: boolean; limit: number }> {
    const rows = await this.follows.list(filter);
    const labelled = await Promise.all(rows.slice(0, filter.limit).map(async (follow) => ({ follow, label: await this.label(follow) })));
    return { rows: labelled, has_more: rows.length > filter.limit, limit: filter.limit };
  }

  async targets_for(user_id: string): Promise<{ author_ids: string[]; tag_ids: string[] }> {
    const all = await this.follows.all_for(user_id);
    return { author_ids: all.filter((f) => f.kind === 'author').map((f) => f.target_id), tag_ids: all.filter((f) => f.kind === 'tag').map((f) => f.target_id) };
  }

  private async label(follow: Follow): Promise<string> {
    if (follow.kind === 'tag') return (await this.terms.find_by_id(follow.target_id))?.name ?? 'Removed tag';
    return (await this.users.find_by_id(follow.target_id))?.display_name ?? 'Unknown writer';
  }

  /** `strict` also requires the target to be followable now: a writer other than yourself, or an active tag. */
  private async check_target(user_id: string, kind: FollowKind, target_id: string, strict: boolean): Promise<void> {
    if (kind === 'tag') {
      const term = await this.terms.find_by_id(target_id);
      if (!term || term.kind !== 'tag') throw missing();
      if (strict && term.status !== 'active') throw new UnprocessableEntityException({ code: 'validation_failed', message: 'This tag is retired.' });
      return;
    }
    const writer = await this.users.find_by_id(target_id);
    if (!writer || !WRITING_ROLES.includes(writer.role) || writer.status !== 'active') throw missing();
    if (strict && writer._id === user_id) throw new UnprocessableEntityException({ code: 'validation_failed', message: 'You cannot follow yourself.' });
  }
}
