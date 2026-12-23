import { Injectable, NotFoundException } from '@nestjs/common';
import { new_uuid_v7 } from '../../platform/id/uuid.v7.util.js';
import { ActivityService } from '../../insights/services/activity.service.js';
import { PostsRepository } from '../../posts/repositories/posts.repository.js';
import type { InteractionKind } from '../domain/interaction.domain.js';
import { InteractionsRepository } from '../repositories/interactions.repository.js';

@Injectable()
export class InteractionsService {
  constructor(private readonly interactions: InteractionsRepository, private readonly posts: PostsRepository, private readonly activity: ActivityService) {}

  /** Idempotent: a repeat changes nothing and counts once. */
  async add(user_id: string, post_id: string, kind: InteractionKind): Promise<void> {
    await this.require_published(post_id);
    const created = await this.interactions.add({ _id: new_uuid_v7(), user_id, post_id, kind, created_at: new Date() });
    if (created && kind === 'bookmark') await this.activity.record('bookmark', user_id, `${user_id}:${post_id}:${Date.now()}`);
    if (created && kind === 'like') await this.posts.adjust_counter(post_id, 'like_count', 1);
  }

  /** Allowed even after the article was withdrawn, so a reader can always clean up. */
  async remove(user_id: string, post_id: string, kind: InteractionKind): Promise<void> {
    const removed = await this.interactions.remove(user_id, post_id, kind);
    if (removed && kind === 'like') await this.posts.adjust_counter(post_id, 'like_count', -1);
  }

  async state(user_id: string, post_id: string): Promise<{ liked: boolean; bookmarked: boolean }> {
    await this.require_published(post_id);
    const [liked, bookmarked] = await Promise.all([this.interactions.has(user_id, post_id, 'like'), this.interactions.has(user_id, post_id, 'bookmark')]);
    return { liked, bookmarked };
  }

  private async require_published(post_id: string): Promise<void> {
    const post = await this.posts.find_by_id(post_id);
    if (!post || post.status !== 'published' || !post.live) throw new NotFoundException({ code: 'not_found', message: 'No such post.' });
  }
}
