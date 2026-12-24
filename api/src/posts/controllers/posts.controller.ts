import { Body, Controller, Delete, Get, Header, HttpCode, NotFoundException, Param, Patch, Post, Query, StreamableFile } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { User } from '../../identity/domain/user.domain.js';
import { RolePolicy } from '../../identity/policies/role.policy.js';
import { CursorCodec } from '../../platform/pagination/cursor.codec.js';
import type { Page } from '../../platform/pagination/page.domain.js';
import { build_page, decode_or_400 } from '../../platform/pagination/page.util.js';
import {
  copy_schema, delete_query_schema, preview_schema, handle_param_schema, size_param_schema, own_list_query_schema, post_id_schema, public_list_query_schema, revision_schema, save_copy_schema, slug_param_schema,
  type CopyBody, type OwnListQuery, type PublicListQuery, type RevisionBody, type SaveCopyBody,
} from '../dto/post.dto.js';
import { MediaService } from '../../media/services/media.service.js';
import { render_markdown } from '../render/markdown.renderer.js';
import { PostsService } from '../services/posts.service.js';
import { PostViewMapper, type ArticleView, type OwnPostView, type OwnSummaryView, type PostCardView } from '../mappers/post.view.mapper.js';

@Controller()
export class PostsController {
  constructor(
    private readonly posts: PostsService, private readonly cursors: CursorCodec, private readonly views: PostViewMapper, private readonly media: MediaService,
  ) {}

  @Get('me/posts')
  @Can(RolePolicy, 'writer')
  async list_own_posts(@CurrentUser() me: User, @Query({ schema: own_list_query_schema }) query: OwnListQuery): Promise<Page<OwnSummaryView>> {
    const scope = { route: 'list_own_posts', filters: { status: query.status }, principal: me._id };
    const position = decode_or_400(this.cursors, query.cursor, scope);
    const rows = await this.posts.list_own({
      author_id: me._id, ...(query.status && { status: query.status }), ...(position && { before: { t: new Date(position.t), i: position.i } }), limit: query.limit,
    });
    const page = build_page(rows, query.limit, this.cursors, scope, (row) => ({ t: row.updated_at.toISOString(), i: row._id }));
    return { items: await Promise.all(page.items.map((row) => this.views.own_summary(row))), next_cursor: page.next_cursor };
  }

  @Post('me/preview')
  @HttpCode(200)
  @Can(RolePolicy, 'writer')
  preview(@Body({ schema: preview_schema }) body: { markdown: string }): { html: string } {
    return { html: render_markdown(body.markdown).html };
  }

  @Post('me/posts')
  @HttpCode(201)
  @Can(RolePolicy, 'writer')
  async create_post(@CurrentUser() me: User, @Body({ schema: copy_schema }) body: CopyBody): Promise<OwnPostView> {
    return this.views.own_post(await this.posts.create(me._id, body));
  }

  @Get('me/posts/:id')
  @Can(RolePolicy, 'writer')
  async get_own_post(@CurrentUser() me: User, @Param('id', { schema: post_id_schema }) id: string): Promise<OwnPostView> {
    return this.views.own_post(await this.posts.get_own(me._id, id));
  }

  @Patch('me/posts/:id')
  @Can(RolePolicy, 'writer')
  async save_post(
    @CurrentUser() me: User, @Param('id', { schema: post_id_schema }) id: string, @Body({ schema: save_copy_schema }) body: SaveCopyBody,
  ): Promise<OwnPostView> {
    return this.views.own_post(await this.posts.save(me._id, id, body.version, body.working));
  }

  @Post('me/posts/:id/publish')
  @HttpCode(200)
  @Can(RolePolicy, 'writer')
  async publish_post(
    @CurrentUser() me: User, @Param('id', { schema: post_id_schema }) id: string, @Body({ schema: revision_schema }) body: RevisionBody,
  ): Promise<OwnPostView> {
    return this.views.own_post(await this.posts.publish(me._id, id, body.version));
  }

  @Post('me/posts/:id/archive')
  @HttpCode(200)
  @Can(RolePolicy, 'writer')
  async archive_post(
    @CurrentUser() me: User, @Param('id', { schema: post_id_schema }) id: string, @Body({ schema: revision_schema }) body: RevisionBody,
  ): Promise<OwnPostView> {
    return this.views.own_post(await this.posts.archive(me._id, id, body.version));
  }

  @Delete('me/posts/:id')
  @HttpCode(204)
  @Can(RolePolicy, 'writer')
  async delete_post(
    @CurrentUser() me: User, @Param('id', { schema: post_id_schema }) id: string, @Query({ schema: delete_query_schema }) query: { version: number },
  ): Promise<void> {
    await this.posts.remove(me._id, id, query.version);
  }

  @Public()
  @Get('public/posts')
  async list_posts(@Query({ schema: public_list_query_schema }) query: PublicListQuery): Promise<Page<PostCardView>> {
    const scope = { route: 'list_posts', filters: { q: query.q, author_id: query.author_id, category_id: query.category_id, tag_id: query.tag_id } };
    const position = decode_or_400(this.cursors, query.cursor, scope);
    const rows = await this.posts.list_public({
      ...(query.q && { q: query.q }), ...(query.author_id && { author_id: query.author_id }),
      ...(query.category_id && { category_id: query.category_id }), ...(query.tag_id && { tag_id: query.tag_id }),
      ...(position && { before: { t: new Date(position.t), i: position.i } }), limit: query.limit,
    });
    const page = build_page(rows, query.limit, this.cursors, scope, (row) => ({ t: row.published_at!.toISOString(), i: row._id }));
    return { items: await this.views.cards(page.items), next_cursor: page.next_cursor };
  }

  /** Streams the cover of the live release only: the id pair must match what readers currently see. */
  @Public()
  @Get('public/posts/:id/covers/:cover_id/:size')
  @Header('Content-Type', 'image/webp')
  @Header('Cache-Control', 'public, max-age=31536000, immutable')
  async get_cover(
    @Param('id', { schema: post_id_schema }) id: string, @Param('cover_id', { schema: post_id_schema }) cover_id: string,
    @Param('size', { schema: size_param_schema }) size: 'small' | 'large',
  ): Promise<StreamableFile> {
    const post = await this.posts.get_public_by_id(id);
    const media = post.live?.cover_id === cover_id ? await this.media.find_ready(cover_id) : null;
    if (!media) throw new NotFoundException({ code: 'not_found', message: 'No such image.' });
    return new StreamableFile((await this.media.read_variant(media, size)).body);
  }

  @Public()
  @Get('public/authors/:handle')
  get_author(@Param('handle', { schema: handle_param_schema }) handle: string) {
    return this.views.author_by_handle(handle);
  }

  @Public()
  @Get('public/posts/:slug')
  async get_article(@Param('slug', { schema: slug_param_schema }) slug: string): Promise<ArticleView> {
    return this.views.article(await this.posts.get_public(slug));
  }
}
