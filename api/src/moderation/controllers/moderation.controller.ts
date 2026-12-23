import { Body, Controller, Get, HttpCode, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { Comment } from '../../community/domain/comment.domain.js';
import type { User } from '../../identity/domain/user.domain.js';
import { UsersService } from '../../identity/users/services/users.service.js';
import { RolePolicy } from '../../identity/policies/role.policy.js';
import { CursorCodec } from '../../platform/pagination/cursor.codec.js';
import type { Page } from '../../platform/pagination/page.domain.js';
import { build_page, decode_or_400 } from '../../platform/pagination/page.util.js';
import { RequestId } from '../../platform/request/request.id.middleware.js';
import type { Post as PostRecord } from '../../posts/domain/post.domain.js';
import { PostViewMapper, type ArticleView, type PostCardView } from '../../posts/mappers/post.view.mapper.js';
import type { Report } from '../domain/report.domain.js';
import {
  comment_decision_schema, comment_queue_query_schema, disposition_schema, new_report_schema, post_decision_schema, report_list_query_schema, staff_id_schema, staff_post_query_schema,
  type CommentDecisionBody, type CommentQueueQuery, type DispositionBody, type NewReportBody, type PostDecisionBody, type ReportListQuery, type StaffPostQuery,
} from '../dto/moderation.dto.js';
import { ModerationService } from '../services/moderation.service.js';

export interface ReportView {
  readonly id: string; readonly reporter_id: string; readonly target_type: string; readonly target_id: string; readonly reason: string; readonly detail?: string;
  readonly status: string; readonly created_at: string; readonly version: number; readonly closed_at?: string; readonly closed_by?: string; readonly resolution?: string;
}

const report_view = (r: Report): ReportView => ({
  id: r._id, reporter_id: r.reporter_id, target_type: r.target_type, target_id: r.target_id, reason: r.reason, ...(r.detail && { detail: r.detail }),
  status: r.status, created_at: r.created_at.toISOString(), version: r.version,
  ...(r.closed_at && { closed_at: r.closed_at.toISOString() }), ...(r.closed_by && { closed_by: r.closed_by }), ...(r.resolution && { resolution: r.resolution }),
});

@Controller()
export class ModerationController {
  constructor(
    private readonly moderation: ModerationService, private readonly views: PostViewMapper,
    private readonly users: UsersService, private readonly cursors: CursorCodec,
  ) {}

  @Post('me/reports')
  @Can(RolePolicy, 'member')
  async create_report(@CurrentUser() me: User, @Body({ schema: new_report_schema }) body: NewReportBody, @Res({ passthrough: true }) response: Response) {
    const { report, created } = await this.moderation.report(me._id, body);
    response.status(created ? 201 : 200);
    return { id: report._id, created_at: report.created_at.toISOString() };
  }

  @Get('console/reports')
  @Can(RolePolicy, 'staff')
  async list_reports(@Query({ schema: report_list_query_schema }) query: ReportListQuery): Promise<Page<ReportView>> {
    const scope = { route: 'list_reports', filters: { status: query.status } };
    const position = decode_or_400(this.cursors, query.cursor, scope);
    const rows = await this.moderation.list_reports({ status: query.status, ...(position && { before: { t: new Date(position.t), i: position.i } }), limit: query.limit });
    const page = build_page(rows, query.limit, this.cursors, scope, (row) => ({ t: row.created_at.toISOString(), i: row._id }));
    return { items: page.items.map(report_view), next_cursor: page.next_cursor };
  }

  @Get('console/reports/:id')
  @Can(RolePolicy, 'staff')
  async get_report(@Param('id', { schema: staff_id_schema }) id: string): Promise<ReportView> {
    return report_view(await this.moderation.get_report(id));
  }

  @Post('console/reports/:id/decision')
  @HttpCode(200)
  @Can(RolePolicy, 'staff')
  async decide_report(
    @CurrentUser() me: User, @RequestId() request_id: string, @Param('id', { schema: staff_id_schema }) id: string, @Body({ schema: disposition_schema }) body: DispositionBody,
  ): Promise<ReportView> {
    return report_view(await this.moderation.decide_report(id, body, { id: me._id, request_id }));
  }

  @Get('console/posts')
  @Can(RolePolicy, 'staff')
  async list_staff_posts(@Query({ schema: staff_post_query_schema }) query: StaffPostQuery) {
    const scope = { route: 'list_staff_posts', filters: { status: query.status } };
    const position = decode_or_400(this.cursors, query.cursor, scope);
    const rows = await this.moderation.list_posts({ status: query.status, ...(position && { before: { t: new Date(position.t), i: position.i } }), limit: query.limit });
    const page = build_page(rows, query.limit, this.cursors, scope, (row) => ({ t: row.updated_at.toISOString(), i: row._id }));
    const cards: PostCardView[] = await this.views.cards(page.items);
    return { items: page.items.map((row, index) => ({ card: cards[index]!, status: row.status, version: row.version, updated_at: row.updated_at.toISOString() })), next_cursor: page.next_cursor };
  }

  @Get('console/posts/:id')
  @Can(RolePolicy, 'staff')
  async get_staff_post(@Param('id', { schema: staff_id_schema }) id: string) {
    return this.staff_post(await this.moderation.get_post(id));
  }

  @Post('console/posts/:id/decision')
  @HttpCode(200)
  @Can(RolePolicy, 'staff')
  async decide_post(
    @CurrentUser() me: User, @RequestId() request_id: string, @Param('id', { schema: staff_id_schema }) id: string, @Body({ schema: post_decision_schema }) body: PostDecisionBody,
  ) {
    return this.staff_post(await this.moderation.decide_post(id, body, { id: me._id, request_id }));
  }

  @Get('console/comments')
  @Can(RolePolicy, 'staff')
  async list_review_comments(@Query({ schema: comment_queue_query_schema }) query: CommentQueueQuery) {
    const scope = { route: 'list_review_comments', filters: { status: query.status } };
    const position = decode_or_400(this.cursors, query.cursor, scope);
    const rows = await this.moderation.list_comments({ status: query.status, ...(position && { before: { t: new Date(position.t), i: position.i } }), limit: query.limit });
    const page = build_page(rows, query.limit, this.cursors, scope, (row) => ({ t: row.created_at.toISOString(), i: row._id }));
    return { items: await Promise.all(page.items.map((row) => this.review_comment(row))), next_cursor: page.next_cursor };
  }

  @Get('console/comments/:id')
  @Can(RolePolicy, 'staff')
  async get_review_comment(@Param('id', { schema: staff_id_schema }) id: string) {
    return this.review_comment(await this.moderation.get_comment(id));
  }

  @Post('console/comments/:id/decision')
  @HttpCode(200)
  @Can(RolePolicy, 'staff')
  async decide_comment(
    @CurrentUser() me: User, @RequestId() request_id: string, @Param('id', { schema: staff_id_schema }) id: string, @Body({ schema: comment_decision_schema }) body: CommentDecisionBody,
  ) {
    return this.review_comment(await this.moderation.decide_comment(id, body, { id: me._id, request_id }));
  }

  private async staff_post(post: PostRecord): Promise<{ article: ArticleView; status: string; version: number; updated_at: string }> {
    return { article: await this.views.article(post), status: post.status, version: post.version, updated_at: post.updated_at.toISOString() };
  }

  private async review_comment(comment: Comment) {
    const author = await this.users.find_by_id(comment.author_id);
    return {
      id: comment._id, post_id: comment.post_id, body: comment.body ?? '', created_at: comment.created_at.toISOString(), version: comment.version, status: comment.status,
      author: { id: comment.author_id, handle: author?.handle ?? 'unknown', display_name: author?.display_name ?? 'Unknown' },
    };
  }
}
