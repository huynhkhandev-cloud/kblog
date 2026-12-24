import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Post, Put, Query } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { User } from '../../identity/domain/user.domain.js';
import { RolePolicy } from '../../identity/policies/role.policy.js';
import { UsersService } from '../../identity/users/services/users.service.js';
import { CursorCodec } from '../../platform/pagination/cursor.codec.js';
import type { Page } from '../../platform/pagination/page.domain.js';
import { build_page, decode_or_400 } from '../../platform/pagination/page.util.js';
import { author_ref, PostViewMapper, type AuthorRef, type PostCardView } from '../../posts/mappers/post.view.mapper.js';
import { handle_param_schema } from '../../posts/dto/post.dto.js';
import { PostsRepository } from '../../posts/repositories/posts.repository.js';
import type { ReactionKind } from '../domain/reaction.domain.js';
import {
  comment_page_query_schema, id_param_schema, reaction_schema_body, share_schema_body, type CommentPageQuery, type ReactionBody, type ShareBody,
} from '../dto/community.dto.js';
import { SharesRepository } from '../repositories/shares.repository.js';
import { ReactionsService } from '../services/reactions.service.js';
import { SharesService } from '../services/shares.service.js';

export interface ShareView { readonly id: string; readonly note?: string; readonly created_at: string; readonly post: PostCardView }

/** Reactions to comments, shares, and the public page every member has. */
@Controller()
export class SocialController {
  constructor(
    private readonly reactions: ReactionsService, private readonly shares: SharesService, private readonly share_rows: SharesRepository,
    private readonly users: UsersService, private readonly posts: PostsRepository, private readonly views: PostViewMapper, private readonly cursors: CursorCodec,
  ) {}

  @Get('me/posts/:id/reactions')
  @Can(RolePolicy, 'member')
  my_reactions(@CurrentUser() me: User, @Param('id', { schema: id_param_schema }) id: string): Promise<Record<string, ReactionKind>> {
    return this.reactions.mine(me._id, id);
  }

  @Put('me/comments/:id/reaction')
  @HttpCode(204)
  @Can(RolePolicy, 'member')
  react(@CurrentUser() me: User, @Param('id', { schema: id_param_schema }) id: string, @Body({ schema: reaction_schema_body }) body: ReactionBody): Promise<void> {
    return this.reactions.react(me._id, id, body.kind);
  }

  @Delete('me/comments/:id/reaction')
  @HttpCode(204)
  @Can(RolePolicy, 'member')
  unreact(@CurrentUser() me: User, @Param('id', { schema: id_param_schema }) id: string): Promise<void> {
    return this.reactions.unreact(me._id, id);
  }

  @Post('me/posts/:id/share')
  @HttpCode(204)
  @Can(RolePolicy, 'member')
  share(@CurrentUser() me: User, @Param('id', { schema: id_param_schema }) id: string, @Body({ schema: share_schema_body }) body: ShareBody): Promise<void> {
    return this.shares.share(me._id, id, body.note);
  }

  @Delete('me/posts/:id/share')
  @HttpCode(204)
  @Can(RolePolicy, 'member')
  unshare(@CurrentUser() me: User, @Param('id', { schema: id_param_schema }) id: string): Promise<void> {
    return this.shares.unshare(me._id, id);
  }

  /** Name and handle only: both are already shown beside every comment this person writes. */
  @Public()
  @Get('public/people/:handle')
  async person(@Param('handle', { schema: handle_param_schema }) handle: string): Promise<AuthorRef> {
    return author_ref(await this.require_person(handle));
  }

  @Public()
  @Get('public/people/:handle/shares')
  async list_shares(@Param('handle', { schema: handle_param_schema }) handle: string, @Query({ schema: comment_page_query_schema }) query: CommentPageQuery): Promise<Page<ShareView>> {
    const user = await this.require_person(handle);
    const scope = { route: 'list_shares', filters: { user_id: user._id } };
    const position = decode_or_400(this.cursors, query.cursor, scope);
    const rows = await this.share_rows.find_by_user({ user_id: user._id, ...(position && { before: { t: new Date(position.t), i: position.i } }), limit: query.limit });
    const page = build_page(rows, query.limit, this.cursors, scope, (row) => ({ t: row.created_at.toISOString(), i: row._id }));
    const cards = new Map((await this.views.cards(await this.posts.find_published_by_ids(page.items.map((row) => row.post_id)))).map((card) => [card.id, card]));
    const items = page.items.flatMap((row): ShareView[] => {
      const post = cards.get(row.post_id);
      return post ? [{ id: row._id, created_at: row.created_at.toISOString(), post, ...(row.note && { note: row.note }) }] : [];
    });
    return { items, next_cursor: page.next_cursor };
  }

  private async require_person(handle: string): Promise<User> {
    const user = await this.users.find_by_handle(handle);
    if (!user || user.status !== 'active') throw new NotFoundException({ code: 'not_found', message: 'No such person.' });
    return user;
  }
}
