import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../../audit/services/audit.service.js';
import { CommentsRepository, type QueueFilter } from '../../community/repositories/comments.repository.js';
import type { Comment } from '../../community/domain/comment.domain.js';
import { PostsRepository, type StaffPostFilter } from '../../posts/repositories/posts.repository.js';
import type { Post } from '../../posts/domain/post.domain.js';
import { ActivityService } from '../../insights/services/activity.service.js';
import { new_uuid_v7 } from '../../platform/id/uuid.v7.util.js';
import type { NewAuditEvent } from '../../audit/domain/audit.event.domain.js';
import type { Report, ReportReason, ReportTarget } from '../domain/report.domain.js';
import { ReportsRepository, type ReportFilter } from '../repositories/reports.repository.js';

const missing = () => new NotFoundException({ code: 'not_found', message: 'Nothing found.' });
const stale = () => new ConflictException({ code: 'version_conflict', message: 'This item changed since you loaded it.' });
const own_content = () => new ForbiddenException({ code: 'own_content', message: 'Route your own content to another moderator.' });

export interface NewReportInput {
  readonly target_type: ReportTarget;
  readonly target_id: string;
  readonly reason: ReportReason;
  readonly detail?: string;
}

export interface Actor {
  readonly id: string;
  readonly request_id: string;
}

@Injectable()
export class ModerationService {
  constructor(
    private readonly posts: PostsRepository, private readonly comments: CommentsRepository,
    private readonly reports: ReportsRepository, private readonly audit: AuditService, private readonly activity: ActivityService,
  ) {}

  // ---- reports raised by readers ----

  /** The first open report per reporter and target returns `created: true`; a repeat returns the original. */
  async report(reporter_id: string, input: NewReportInput): Promise<{ report: Report; created: boolean }> {
    if (!(await this.is_publicly_visible(input.target_type, input.target_id))) throw missing();
    const opened = await this.reports.open_case({
      _id: new_uuid_v7(), reporter_id, target_type: input.target_type, target_id: input.target_id, reason: input.reason,
      ...(input.detail && { detail: input.detail }), status: 'open', version: 1, created_at: new Date(),
    });
    if (opened.created) await this.activity.record('report', reporter_id, opened.report._id);
    return opened;
  }

  list_reports(filter: ReportFilter) {
    return this.reports.find(filter);
  }

  async get_report(id: string): Promise<Report> {
    const report = await this.reports.find_by_id(id);
    if (!report) throw missing();
    return report;
  }

  async decide_report(id: string, input: { status: 'resolved' | 'dismissed'; resolution: string; version: number }, actor: Actor): Promise<Report> {
    const current = await this.get_report(id);
    if (await this.is_own_target(current, actor.id)) throw own_content();
    const closed = await this.reports.close(id, input.version, input.status, input.resolution, actor.id);
    if (!closed) throw current.status === 'open' ? stale() : new ConflictException({ code: 'already_closed', message: 'This case is already closed.' });
    await this.record(actor, { action: 'decide_report', target_type: 'report', target_id: id, reason: input.resolution });
    return closed;
  }

  // ---- posts ----

  list_posts(filter: StaffPostFilter) {
    return this.posts.find_staff(filter);
  }

  async get_post(id: string): Promise<Post> {
    const post = await this.posts.find_by_id(id);
    if (!post?.live || !['published', 'archived', 'hidden'].includes(post.status)) throw missing();
    return post;
  }

  /** Hide a published post, or clear a hold back to archived so the author republishes deliberately. */
  async decide_post(id: string, input: { action: 'hide' | 'clear'; version: number; reason: string }, actor: Actor): Promise<Post> {
    const current = await this.get_post(id);
    if (current.author_id === actor.id) throw own_content();
    const [from, to] = input.action === 'hide' ? (['published', 'hidden'] as const) : (['hidden', 'archived'] as const);
    const next = await this.posts.staff_transition(id, input.version, from, to);
    if (!next) throw stale();
    await this.record(actor, { action: 'decide_post', target_type: 'post', target_id: id, reason: input.reason });
    return next;
  }

  // ---- comments ----

  list_comments(filter: QueueFilter) {
    return this.comments.find_queue(filter);
  }

  async get_comment(id: string): Promise<Comment> {
    const comment = await this.comments.find_by_id(id);
    if (!comment || comment.status === 'deleted') throw missing();
    return comment;
  }

  /** Approve pending or hidden to visible; hide pending or visible. Keeps the public count in step. */
  async decide_comment(id: string, input: { action: 'approve' | 'hide'; version: number; reason: string }, actor: Actor): Promise<Comment> {
    const current = await this.get_comment(id);
    if (current.author_id === actor.id) throw own_content();
    const approving = input.action === 'approve';
    const from = approving ? (['pending', 'hidden'] as const) : (['pending', 'visible'] as const);
    const target = approving ? 'visible' : 'hidden';
    const before = await this.comments.staff_transition(id, input.version, from, target);
    if (!before) throw stale();
    if (target === 'visible') await this.posts.adjust_counter(before.post_id, 'comment_count', 1);
    else if (before.status === 'visible') await this.posts.adjust_counter(before.post_id, 'comment_count', -1);
    await this.record(actor, { action: 'decide_comment', target_type: 'comment', target_id: id, reason: input.reason });
    return { ...before, status: target, version: before.version + 1, updated_at: new Date() };
  }

  private async is_publicly_visible(type: ReportTarget, id: string): Promise<boolean> {
    if (type === 'post') {
      const post = await this.posts.find_by_id(id);
      return post?.status === 'published' && post.live !== undefined;
    }
    const comment = await this.comments.find_by_id(id);
    if (comment?.status !== 'visible') return false;
    const post = await this.posts.find_by_id(comment.post_id);
    return post?.status === 'published';
  }

  private async is_own_target(report: Report, user_id: string): Promise<boolean> {
    if (report.target_type === 'post') return (await this.posts.find_by_id(report.target_id))?.author_id === user_id;
    return (await this.comments.find_by_id(report.target_id))?.author_id === user_id;
  }

  private record(actor: Actor, event: Pick<NewAuditEvent, 'action' | 'target_type' | 'target_id' | 'reason'>): Promise<void> {
    return this.audit.record({ actor_id: actor.id, request_id: actor.request_id, ...event });
  }
}
