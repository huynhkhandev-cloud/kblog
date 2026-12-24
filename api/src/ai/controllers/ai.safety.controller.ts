import { BadRequestException, Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { z } from 'zod';
import type { User } from '../../identity/domain/user.domain.js';
import { RequestId } from '../../platform/request/request.id.middleware.js';
import { RolePolicy } from '../../identity/policies/role.policy.js';
import type { Delegation } from '../repositories/ai.delegation.repository.js';
import { AiDelegateService } from '../services/ai.delegate.service.js';
import { AiSafetyService, type ActivitySafety, type CommentSafety, type PostSafety, type ReportSafety, type AccountSafety, type AuditSafety, type SettingsSafety } from '../services/ai.safety.service.js';

const MAX_DAYS = 91;
const language_schema = z.enum(['en', 'vi']).default('vi').transform((lang) => (lang === 'en' ? 'English' : 'Vietnamese'));
const posts_query = z.object({ lang: language_schema }).strict();
const comments_query = z.object({ lang: language_schema, status: z.enum(['pending', 'visible', 'hidden']) }).strict();
const period_query = z.object({ lang: language_schema, from: z.iso.date(), to: z.iso.date() }).strict();

@Controller('console/ai/safety')
export class AiSafetyController {
  constructor(private readonly safety: AiSafetyService, private readonly delegate: AiDelegateService) {}

  @Get('posts')
  @Can(RolePolicy, 'staff')
  posts(@Query({ schema: posts_query }) query: z.infer<typeof posts_query>): Promise<PostSafety> {
    return this.safety.posts(query.lang);
  }

  @Get('posts/:id')
  @Can(RolePolicy, 'staff')
  post(@Param('id', { schema: z.uuid() }) id: string, @Query({ schema: posts_query }) query: z.infer<typeof posts_query>): Promise<PostSafety> {
    return this.safety.post(id, query.lang);
  }

  @Get('comments')
  @Can(RolePolicy, 'staff')
  comments(@Query({ schema: comments_query }) query: z.infer<typeof comments_query>): Promise<CommentSafety> {
    return this.safety.comments(query.status, query.lang);
  }

  @Get('reports')
  @Can(RolePolicy, 'staff')
  async reports(@Query({ schema: posts_query }) query: z.infer<typeof posts_query>): Promise<ReportSafety & { delegated: boolean }> {
    const [review, delegation] = await Promise.all([this.safety.reports(query.lang), this.delegate.read()]);
    return { ...review, delegated: delegation.enabled };
  }

  @Get('users')
  @Can(RolePolicy, 'staff')
  accounts(@Query({ schema: posts_query }) query: z.infer<typeof posts_query>): Promise<AccountSafety> {
    return this.safety.accounts(query.lang);
  }

  @Get('audit')
  @Can(RolePolicy, 'admin')
  audit_log(@Query({ schema: posts_query }) query: z.infer<typeof posts_query>): Promise<AuditSafety> {
    return this.safety.audit_log(query.lang);
  }

  @Get('settings')
  @Can(RolePolicy, 'staff')
  settings_check(@Query({ schema: posts_query }) query: z.infer<typeof posts_query>): Promise<SettingsSafety> {
    return this.safety.settings_check(query.lang);
  }

  /** Letting the AI act on its own is an admin's decision. */
  @Patch('delegation')
  @Can(RolePolicy, 'admin')
  set_delegation(@CurrentUser() me: User, @RequestId() request_id: string, @Body({ schema: z.object({ enabled: z.boolean() }).strict() }) body: { enabled: boolean }): Promise<Delegation> {
    return this.delegate.set(body.enabled, me._id, request_id);
  }

  @Get('activity')
  @Can(RolePolicy, 'staff')
  activity(@Query({ schema: period_query }) query: z.infer<typeof period_query>): Promise<ActivitySafety> {
    const from = new Date(`${query.from}T00:00:00Z`);
    const to = new Date(`${query.to}T00:00:00Z`);
    const days = (to.getTime() - from.getTime()) / 86_400_000 + 1;
    if (days < 1 || days > MAX_DAYS) throw new BadRequestException('Pick a range of 1 to 91 days.');
    return this.safety.period(from, to, query.lang);
  }
}
