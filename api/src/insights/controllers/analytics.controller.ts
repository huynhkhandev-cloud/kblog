import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { z } from 'zod';
import { RolePolicy } from '../../identity/policies/role.policy.js';
import { ACTIVITY_RETENTION_DAYS, MAX_ANALYTICS_DAYS, type DayCounts } from '../domain/activity.domain.js';
import { ActivityService } from '../services/activity.service.js';

const DAY_MS = 86_400_000;
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), 'Not a date');
const query_schema = z.object({ from: date, to: date }).strict();

@Controller('console/analytics')
export class AnalyticsController {
  constructor(private readonly activity: ActivityService) {}

  /** At most 31 days, all within the last 90 UTC dates. */
  @Get()
  @Can(RolePolicy, 'staff')
  async get_analytics(@Query({ schema: query_schema }) query: z.infer<typeof query_schema>): Promise<{ days: DayCounts[] }> {
    const from = new Date(`${query.from}T00:00:00Z`);
    const to = new Date(`${query.to}T00:00:00Z`);
    const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
    const span = (to.getTime() - from.getTime()) / DAY_MS + 1;
    const invalid = (issue: string) => new BadRequestException({ code: 'validation_failed', message: 'The date range is not allowed.', fields: [{ path: 'from', issue }] });
    if (span < 1) throw invalid('`from` must not be after `to`.');
    if (span > MAX_ANALYTICS_DAYS) throw invalid(`Ask for at most ${MAX_ANALYTICS_DAYS} days.`);
    if (to > today) throw invalid('`to` cannot be in the future.');
    if (from.getTime() < today.getTime() - (ACTIVITY_RETENTION_DAYS - 1) * DAY_MS) throw invalid(`History is kept for ${ACTIVITY_RETENTION_DAYS} days.`);
    return { days: await this.activity.daily(from, to) };
  }
}
