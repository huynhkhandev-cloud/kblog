import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { new_uuid_v7 } from '../../platform/id/uuid.v7.util.js';
import { ActivityService } from '../../insights/services/activity.service.js';
import { PostsRepository } from '../../posts/repositories/posts.repository.js';
import { SettingsService } from '../../settings/services/settings.service.js';
import { initial_comment_status, type Comment } from '../domain/comment.domain.js';
import { CommentsRepository, type PublicCommentFilter } from '../repositories/comments.repository.js';

const not_found = () => new NotFoundException({ code: 'not_found', message: 'No such post or comment.' });

@Injectable()
export class CommentsService {
  constructor(private readonly comments: CommentsRepository, private readonly posts: PostsRepository, private readonly settings: SettingsService, private readonly activity: ActivityService) {}

  /** Top comments of a published post, newest first. */
  async list_public(filter: PublicCommentFilter): Promise<readonly Comment[]> {
    await this.require_published(filter.post_id);
    return this.comments.find_roots(filter);
  }

  async add(author_id: string, post_id: string, body: string, reply_to?: string): Promise<Comment> {
    await this.require_published(post_id);
    if (!(await this.settings.get()).comments_open) throw new ForbiddenException({ code: 'comments_closed', message: 'New comments are closed.' });
    const parent_id = reply_to ? await this.thread_of(reply_to, post_id) : undefined;
    const now = new Date();
    const comment: Comment = { _id: new_uuid_v7(), post_id, author_id, ...(parent_id && { parent_id }), body, status: initial_comment_status(body), version: 1, created_at: now, updated_at: now };
    await this.comments.insert(comment);
    await this.activity.record('comment', author_id, comment._id);
    if (comment.status === 'visible') await this.posts.adjust_counter(post_id, 'comment_count', 1);
    return comment;
  }

  /** Author-only terminal delete. Lowers the public count only if the comment was counted. */
  async remove_own(author_id: string, id: string, version: number): Promise<void> {
    const before = await this.comments.delete_own(id, author_id, version);
    if (before) {
      if (before.status === 'visible') await this.posts.adjust_counter(before.post_id, 'comment_count', -1);
      return;
    }
    const existing = await this.comments.find_by_id(id);
    if (!existing || existing.author_id !== author_id || existing.status === 'deleted') throw not_found();
    throw new ConflictException({ code: 'version_conflict', message: 'The comment changed since you loaded it.' });
  }

  /** Answering a reply joins the same thread. */
  private async thread_of(comment_id: string, post_id: string): Promise<string> {
    const target = await this.comments.find_by_id(comment_id);
    if (!target || target.post_id !== post_id || target.status !== 'visible') throw not_found();
    return target.parent_id ?? target._id;
  }

  private async require_published(post_id: string): Promise<void> {
    const post = await this.posts.find_by_id(post_id);
    if (!post || post.status !== 'published' || !post.live) throw not_found();
  }
}
