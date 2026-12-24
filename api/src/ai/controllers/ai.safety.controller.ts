import { BadRequestException, Controller, Get, Param, Query } from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { z } from 'zod';
import { RolePolicy } from '../../identity/policies/role.policy.js';
import { AiSafetyService, type ActivitySafety, type CommentSafety, type PostSafety } from '../services/ai.safety.service.js';

const MAX_DAYS = 91;
const language_schema = z.enum(['en', 'vi']).default('vi').transform((lang) => (lang === 'en' ? 'English' : 'Vietnamese'));
const posts_query = z.object({ lang: language_schema }).strict();
const comments_query = z.object({ lang: language_schema, status: z.enum(['pending', 'visible', 'hidden']) }).strict();
const period_query = z.object({ lang: language_schema, from: z.iso.date(), to: z.iso.date() }).strict();

@Controller('console/ai/safety')
export class AiSafetyController {
  constructor(private readonly safety: AiSafetyService) {}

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
