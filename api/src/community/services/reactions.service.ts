import { Injectable, NotFoundException } from '@nestjs/common';
import { new_uuid_v7 } from '../../platform/id/uuid.v7.util.js';
import { PostsRepository } from '../../posts/repositories/posts.repository.js';
import type { ReactionKind } from '../domain/reaction.domain.js';
import { CommentsRepository } from '../repositories/comments.repository.js';
import { ReactionsRepository } from '../repositories/reactions.repository.js';

@Injectable()
export class ReactionsService {
  constructor(private readonly reactions: ReactionsRepository, private readonly comments: CommentsRepository, private readonly posts: PostsRepository) {}

  async react(user_id: string, comment_id: string, kind: ReactionKind): Promise<void> {
    const comment = await this.comments.find_by_id(comment_id);
    const post = comment && comment.status === 'visible' ? await this.posts.find_by_id(comment.post_id) : null;
    if (!comment || !post || post.status !== 'published') throw new NotFoundException({ code: 'not_found', message: 'No such comment.' });
    await this.reactions.put({ _id: new_uuid_v7(), comment_id, post_id: comment.post_id, user_id, kind, created_at: new Date() });
  }

  unreact(user_id: string, comment_id: string): Promise<void> {
    return this.reactions.remove(comment_id, user_id);
  }

  /** This person's reactions under one post, by comment id. */
  async mine(user_id: string, post_id: string): Promise<Record<string, ReactionKind>> {
    return Object.fromEntries((await this.reactions.find_mine(user_id, post_id)).map((reaction) => [reaction.comment_id, reaction.kind]));
  }
}
