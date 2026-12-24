import { Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { z } from 'zod';
import type { User } from '../../identity/domain/user.domain.js';
import { RolePolicy } from '../../identity/policies/role.policy.js';
import { CursorCodec } from '../../platform/pagination/cursor.codec.js';
import { page_query_schema, type Page } from '../../platform/pagination/page.domain.js';
import { build_page, decode_or_400 } from '../../platform/pagination/page.util.js';
import { PostsRepository } from '../../posts/repositories/posts.repository.js';
import { PostViewMapper, type PostCardView } from '../../posts/mappers/post.view.mapper.js';
import { FOLLOW_KINDS } from '../domain/follow.domain.js';
import { FollowingOverviewService, type FollowingOverview } from '../services/following.overview.service.js';
import { FollowsService } from '../services/follows.service.js';

const target_params = z.object({ kind: z.enum(FOLLOW_KINDS), target_id: z.string().min(1).max(64) });
const page_query = page_query_schema.strict();
type Target = z.infer<typeof target_params>;

export interface FollowView {
  readonly kind: string;
  readonly target_id: string;
  readonly label: string;
  readonly created_at: string;
}

@Controller('me')
export class FollowsController {
  constructor(
    private readonly follows: FollowsService, private readonly posts: PostsRepository,
    private readonly views: PostViewMapper, private readonly cursors: CursorCodec, private readonly overviews: FollowingOverviewService,
  ) {}

  @Get('follows')
  @Can(RolePolicy, 'member')
  async list_follows(@CurrentUser() me: User, @Query({ schema: page_query }) query: z.infer<typeof page_query>): Promise<Page<FollowView>> {
    const scope = { route: 'list_follows', filters: {}, principal: me._id };
    const position = decode_or_400(this.cursors, query.cursor, scope);
    const { rows, has_more } = await this.follows.list({ user_id: me._id, ...(position && { before: { t: new Date(position.t), i: position.i } }), limit: query.limit });
    const last = rows.at(-1)?.follow;
    return {
      items: rows.map(({ follow, label }) => ({ kind: follow.kind, target_id: follow.target_id, label, created_at: follow.created_at.toISOString() })),
      next_cursor: has_more && last ? this.cursors.encode({ t: last.created_at.toISOString(), i: last._id }, scope) : null,
    };
  }

  @Get('following')
  @Can(RolePolicy, 'member')
  get_overview(@CurrentUser() me: User): Promise<FollowingOverview> {
    return this.overviews.overview(me._id);
  }

  @Get('follows/:kind/:target_id')
  @Can(RolePolicy, 'member')
  async get_follow_state(@CurrentUser() me: User, @Param({ schema: target_params }) target: Target): Promise<{ following: boolean }> {
    return { following: await this.follows.is_following(me._id, target.kind, target.target_id) };
  }

  @Post('follows/:kind/:target_id')
  @HttpCode(204)
  @Can(RolePolicy, 'member')
  follow(@CurrentUser() me: User, @Param({ schema: target_params }) target: Target): Promise<void> {
    return this.follows.follow(me._id, target.kind, target.target_id);
  }

  @Delete('follows/:kind/:target_id')
  @HttpCode(204)
  @Can(RolePolicy, 'member')
  unfollow(@CurrentUser() me: User, @Param({ schema: target_params }) target: Target): Promise<void> {
    return this.follows.unfollow(me._id, target.kind, target.target_id);
  }

  /** Live articles from followed writers or tags, each once, newest first. */
  @Get('feed')
  @Can(RolePolicy, 'member')
  async get_feed(@CurrentUser() me: User, @Query({ schema: page_query }) query: z.infer<typeof page_query>): Promise<Page<PostCardView>> {
    const scope = { route: 'get_feed', filters: {}, principal: me._id };
    const position = decode_or_400(this.cursors, query.cursor, scope);
    const { author_ids, tag_ids } = await this.follows.targets_for(me._id);
    const rows = await this.posts.find_feed({ author_ids, tag_ids, ...(position && { before: { t: new Date(position.t), i: position.i } }), limit: query.limit });
    const page = build_page(rows, query.limit, this.cursors, scope, (row) => ({ t: row.published_at!.toISOString(), i: row._id }));
    return { items: await this.views.cards(page.items), next_cursor: page.next_cursor };
  }
}
