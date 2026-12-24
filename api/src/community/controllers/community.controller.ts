import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { User } from '../../identity/domain/user.domain.js';
import { UsersService } from '../../identity/users/services/users.service.js';
import { RolePolicy } from '../../identity/policies/role.policy.js';
import { CursorCodec } from '../../platform/pagination/cursor.codec.js';
import type { Page } from '../../platform/pagination/page.domain.js';
import { build_page, decode_or_400 } from '../../platform/pagination/page.util.js';
import { PostsRepository } from '../../posts/repositories/posts.repository.js';
import { PostViewMapper, type PostCardView } from '../../posts/mappers/post.view.mapper.js';
import { InteractionsRepository } from '../repositories/interactions.repository.js';
import type { Comment } from '../domain/comment.domain.js';
import {
  comment_add_schema, comment_delete_query_schema, comment_page_query_schema, id_param_schema, type CommentAddBody, type CommentPageQuery,
} from '../dto/community.dto.js';
import type { ReactionKind } from '../domain/reaction.domain.js';
import { CommentsRepository } from '../repositories/comments.repository.js';
import { ReactionsRepository, type ReactionCount } from '../repositories/reactions.repository.js';
import { CommentsService } from '../services/comments.service.js';
import { InteractionsService } from '../services/interactions.service.js';

export interface CommentView {
  readonly id: string;
  readonly post_id: string;
  readonly author: { readonly id: string; readonly handle: string; readonly display_name: string; readonly is_ai?: true };
  readonly body: string;
  readonly created_at: string;
  readonly version: number;
  readonly parent_id?: string;
  readonly deleted?: true;
  readonly reactions: Partial<Record<ReactionKind, number>>;
  readonly replies?: readonly CommentView[];
}

@Controller()
export class CommunityController {
  constructor(
    private readonly comments: CommentsService, private readonly interactions: InteractionsService,
    private readonly users: UsersService, private readonly cursors: CursorCodec, private readonly edges: InteractionsRepository,
    private readonly posts: PostsRepository, private readonly views: PostViewMapper,
    private readonly comment_rows: CommentsRepository, private readonly reactions: ReactionsRepository,
  ) {}

  @Public()
  @Get('public/posts/:id/comments')
  async list_comments(@Param('id', { schema: id_param_schema }) id: string, @Query({ schema: comment_page_query_schema }) query: CommentPageQuery): Promise<Page<CommentView>> {
    const scope = { route: 'list_comments', filters: { post_id: id } };
    const position = decode_or_400(this.cursors, query.cursor, scope);
    const rows = await this.comments.list_public({ post_id: id, ...(position && { before: { t: new Date(position.t), i: position.i } }), limit: query.limit });
    const page = build_page(rows, query.limit, this.cursors, scope, (row) => ({ t: row.created_at.toISOString(), i: row._id }));
    const replies = await this.comment_rows.find_replies(page.items.map((row) => row._id));
    const counts = await this.reactions.count([...page.items, ...replies].map((row) => row._id));
    const items = await Promise.all(page.items.map(async (row) => ({
      ...(await this.view(row, counts)),
      replies: await Promise.all(replies.filter((reply) => reply.parent_id === row._id).map((reply) => this.view(reply, counts))),
    })));
    // A deleted comment stays only while it still has replies under it.
    return { items: items.filter((item) => !item.deleted || item.replies.length > 0), next_cursor: page.next_cursor };
  }

  @Post('me/posts/:id/comments')
  @HttpCode(201)
  @Can(RolePolicy, 'member')
  async add_comment(
    @CurrentUser() me: User, @Param('id', { schema: id_param_schema }) id: string, @Body({ schema: comment_add_schema }) body: CommentAddBody,
  ): Promise<CommentView & { status: string }> {
    const comment = await this.comments.add(me._id, id, body.body, body.parent_id);
    return { ...(await this.view(comment)), status: comment.status };
  }

  @Delete('me/comments/:id')
  @HttpCode(204)
  @Can(RolePolicy, 'member')
  async delete_comment(
    @CurrentUser() me: User, @Param('id', { schema: id_param_schema }) id: string, @Query({ schema: comment_delete_query_schema }) query: { version: number },
  ): Promise<void> {
    await this.comments.remove_own(me._id, id, query.version);
  }

  /** Saved articles still published, newest save first. A page can be shorter than `limit` when saved articles were withdrawn. */
  @Get('me/bookmarks')
  @Can(RolePolicy, 'member')
  async list_bookmarks(@CurrentUser() me: User, @Query({ schema: comment_page_query_schema }) query: CommentPageQuery): Promise<Page<PostCardView>> {
    const scope = { route: 'list_bookmarks', filters: {}, principal: me._id };
    const position = decode_or_400(this.cursors, query.cursor, scope);
    const edges = await this.edges.list_bookmarks({ user_id: me._id, ...(position && { before: { t: new Date(position.t), i: position.i } }), limit: query.limit });
    const page = build_page(edges, query.limit, this.cursors, scope, (edge) => ({ t: edge.created_at.toISOString(), i: edge._id }));
    const posts = await this.posts.find_published_by_ids(page.items.map((edge) => edge.post_id));
    return { items: await this.views.cards(posts), next_cursor: page.next_cursor };
  }

  @Get('me/posts/:id/state')
  @Can(RolePolicy, 'member')
  state(@CurrentUser() me: User, @Param('id', { schema: id_param_schema }) id: string) {
    return this.interactions.state(me._id, id);
  }

  @Post('me/posts/:id/like')
  @HttpCode(204)
  @Can(RolePolicy, 'member')
  like_post(@CurrentUser() me: User, @Param('id', { schema: id_param_schema }) id: string): Promise<void> {
    return this.interactions.add(me._id, id, 'like');
  }

  @Delete('me/posts/:id/like')
  @HttpCode(204)
  @Can(RolePolicy, 'member')
  unlike_post(@CurrentUser() me: User, @Param('id', { schema: id_param_schema }) id: string): Promise<void> {
    return this.interactions.remove(me._id, id, 'like');
  }

  @Post('me/posts/:id/bookmark')
  @HttpCode(204)
  @Can(RolePolicy, 'member')
  bookmark_post(@CurrentUser() me: User, @Param('id', { schema: id_param_schema }) id: string): Promise<void> {
    return this.interactions.add(me._id, id, 'bookmark');
  }

  @Delete('me/posts/:id/bookmark')
  @HttpCode(204)
  @Can(RolePolicy, 'member')
  unbookmark_post(@CurrentUser() me: User, @Param('id', { schema: id_param_schema }) id: string): Promise<void> {
    return this.interactions.remove(me._id, id, 'bookmark');
  }

  private async view(comment: Comment, counts: readonly ReactionCount[] = []): Promise<CommentView> {
    const author = await this.users.find_by_id(comment.author_id);
    return {
      id: comment._id, post_id: comment.post_id, body: comment.body ?? '', ...(comment.parent_id && { parent_id: comment.parent_id }), ...(comment.status === 'deleted' && { deleted: true as const }),
      reactions: Object.fromEntries(counts.filter((row) => row.comment_id === comment._id).map((row) => [row.kind, row.count])), created_at: comment.created_at.toISOString(), version: comment.version,
      author: { id: comment.author_id, handle: author?.handle ?? 'unknown', display_name: author?.display_name ?? 'Unknown', ...(author?.is_ai && { is_ai: true as const }) },
    };
  }
}
