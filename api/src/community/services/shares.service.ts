import { Injectable, NotFoundException } from '@nestjs/common';
import { new_uuid_v7 } from '../../platform/id/uuid.v7.util.js';
import { PostsRepository } from '../../posts/repositories/posts.repository.js';
import { SharesRepository } from '../repositories/shares.repository.js';

@Injectable()
export class SharesService {
  constructor(private readonly shares: SharesRepository, private readonly posts: PostsRepository) {}

  async share(user_id: string, post_id: string, note?: string): Promise<void> {
    const post = await this.posts.find_by_id(post_id);
    if (!post || post.status !== 'published' || !post.live) throw new NotFoundException({ code: 'not_found', message: 'No such post.' });
    await this.shares.put({ _id: new_uuid_v7(), user_id, post_id, ...(note && { note }), created_at: new Date() });
  }

  unshare(user_id: string, post_id: string): Promise<void> {
    return this.shares.remove(user_id, post_id);
  }
}
