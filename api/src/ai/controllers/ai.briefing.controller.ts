import { Controller, Get, Query } from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { RolePolicy } from '../../identity/policies/role.policy.js';
import { AiBriefingService, type Briefing } from '../services/ai.briefing.service.js';

const LANGUAGES: Readonly<Record<string, string>> = { en: 'English', vi: 'Vietnamese' };
const PARTS = ['morning', 'afternoon', 'evening'];

@Controller('console/ai')
export class AiBriefingController {
  constructor(private readonly briefings: AiBriefingService) {}

  @Get('briefing')
  @Can(RolePolicy, 'staff')
  briefing(@Query('lang') lang?: unknown, @Query('part') part?: unknown): Promise<Briefing> {
    return this.briefings.brief(PARTS.includes(String(part)) ? String(part) : 'morning', LANGUAGES[String(lang)] ?? 'Vietnamese');
  }
}
