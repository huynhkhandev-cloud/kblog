import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { z } from 'zod';
import { RolePolicy } from '../../identity/policies/role.policy.js';
import { AiBriefingService, type Briefing } from '../services/ai.briefing.service.js';

const LANGUAGES: Readonly<Record<string, string>> = { en: 'English', vi: 'Vietnamese' };
const PARTS = ['morning', 'afternoon', 'evening'];

const chat_schema = z.object({
  lang: z.enum(['en', 'vi']),
  messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(600) }).strict()).min(1).max(8),
}).strict();

@Controller('console/ai')
export class AiBriefingController {
  constructor(private readonly briefings: AiBriefingService) {}

  @Get('briefing')
  @Can(RolePolicy, 'staff')
  briefing(@Query('lang') lang?: unknown, @Query('part') part?: unknown): Promise<Briefing> {
    return this.briefings.brief(PARTS.includes(String(part)) ? String(part) : 'morning', LANGUAGES[String(lang)] ?? 'Vietnamese');
  }

  @Post('chat')
  @HttpCode(200)
  @Can(RolePolicy, 'staff')
  chat(@Body({ schema: chat_schema }) body: z.infer<typeof chat_schema>): Promise<{ text: string | null }> {
    return this.briefings.answer(body.messages, LANGUAGES[body.lang]!);
  }
}
