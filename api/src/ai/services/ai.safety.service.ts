import { Inject, Injectable, Logger } from '@nestjs/common';
import { ActivityService } from '../../insights/services/activity.service.js';
import { ModerationService } from '../../moderation/services/moderation.service.js';
import type { Post } from '../../posts/domain/post.domain.js';
import { AiClient, type ChatMessage } from '../client/ai.client.js';
import { AI_CONFIG } from '../config/ai.config.tokens.js';
import type { AiConfig } from '../config/ai.config.js';
import { activity_safety_prompt, post_safety_prompt } from './ai.persona.js';
import { parse_review, type Verdict } from './ai.safety.util.js';
import { clean_text } from './ai.text.util.js';

const POSTS_REVIEWED = 20;
const EXCERPT_CHARS = 1_200;
/** One post on its own is read almost whole. */
const SINGLE_CHARS = 8_000;
const QUEUE_CAP = 50;
const CACHE_TTL_MS = 10 * 60 * 1000;
const CALLS_PER_MINUTE = 10;
const SPIKE_MIN = 5;
const SPIKE_TIMES = 3;
const OVERDUE_MS = 86_400_000;

export type Level = 'safe' | 'watch' | 'risk';

export interface PostFinding {
  readonly id: string;
  readonly title: string;
  readonly level: 'high' | 'watch';
  readonly category: Verdict['category'] | 'reported';
  /** The model's words; empty for a finding that comes from reader reports. */
  readonly reason: string;
  readonly reports: number;
}

export interface Signal { readonly key: 'open_reports' | 'pending_comments' | 'signup_spike' | 'comment_spike'; readonly level: 'high' | 'watch'; readonly count: number; readonly day?: string }

export interface PostSafety { readonly name: string; readonly level: Level; readonly summary: string | null; readonly reviewed: number; readonly findings: readonly PostFinding[] }
export interface ActivitySafety { readonly name: string; readonly level: Level; readonly summary: string | null; readonly signals: readonly Signal[] }

const level_of = (items: readonly { level: 'high' | 'watch' }[]): Level => (items.some((item) => item.level === 'high') ? 'risk' : items.length > 0 ? 'watch' : 'safe');

/** Safety advice for staff. Reader reports and counts decide the warnings on their own; the model only adds to them. */
@Injectable()
export class AiSafetyService {
  private readonly logger = new Logger(AiSafetyService.name);
  private readonly client: AiClient;
  private readonly cache = new Map<string, { at: number; answer: string }>();
  private calls: number[] = [];

  constructor(@Inject(AI_CONFIG) private readonly config: AiConfig, private readonly moderation: ModerationService, private readonly activity: ActivityService) {
    this.client = new AiClient(config);
  }

  async posts(language: string): Promise<PostSafety> {
    const rows = await this.moderation.list_posts({ status: 'published', limit: POSTS_REVIEWED });
    return this.review(rows.slice(0, POSTS_REVIEWED), EXCERPT_CHARS, language);
  }

  async post(id: string, language: string): Promise<PostSafety> {
    return this.review([await this.moderation.get_post(id)], SINGLE_CHARS, language);
  }

  private async review(rows: readonly Post[], chars: number, language: string): Promise<PostSafety> {
    const reports = await this.moderation.list_reports({ status: 'open', limit: QUEUE_CAP });
    const posts = rows.filter((row) => row.live);
    const reported = new Map<string, number>();
    for (const report of reports) if (report.target_type === 'post') reported.set(report.target_id, (reported.get(report.target_id) ?? 0) + 1);

    const offered = posts.map((post) => ({ title: post.live!.title, text: post.live!.plain_text.slice(0, chars) }));
    let review: ReturnType<typeof parse_review> | null = null;
    if (offered.length > 0) {
      const key = `posts:${language}:${chars}:${posts.map((post) => `${post._id}.${post.version}`).join(',')}`;
      review = await this.ask(key, post_safety_prompt(offered, language), (raw) => parse_review(raw, offered.length));
    }
    const findings: PostFinding[] = posts.flatMap((post, index) => {
      const verdict = review?.verdicts.find((item) => item.n === index + 1);
      const count = reported.get(post._id) ?? 0;
      if (!verdict && count === 0) return [];
      return [{ id: post._id, title: post.live!.title, level: count > 1 || verdict?.level === 'high' ? 'high' : 'watch', category: verdict?.category ?? 'reported', reason: verdict?.reason ?? '', reports: count }];
    });
    findings.sort((a, b) => Number(b.level === 'high') - Number(a.level === 'high'));
    return { name: this.config.bot_name, level: level_of(findings), summary: review?.summary || null, reviewed: review ? offered.length : 0, findings };
  }

  async period(from: Date, to: Date, language: string): Promise<ActivitySafety> {
    const [days, reports, comments] = await Promise.all([
      this.activity.daily(from, to),
      this.moderation.list_reports({ status: 'open', limit: QUEUE_CAP }),
      this.moderation.list_comments({ status: 'pending', limit: QUEUE_CAP }),
    ]);
    const signals: Signal[] = [];
    const overdue = reports.some((report) => Date.now() - report.created_at.getTime() > OVERDUE_MS);
    if (reports.length > 0) signals.push({ key: 'open_reports', level: overdue ? 'high' : 'watch', count: reports.length });
    if (comments.length > 0) signals.push({ key: 'pending_comments', level: 'watch', count: comments.length });
    for (const [key, field] of [['signup_spike', 'signups'], ['comment_spike', 'comments']] as const) {
      const average = days.reduce((sum, day) => sum + day[field], 0) / Math.max(1, days.length);
      const peak = days.reduce((top, day) => (day[field] > top[field] ? day : top), days[0]!);
      if (peak && peak[field] >= SPIKE_MIN && peak[field] >= average * SPIKE_TIMES) signals.push({ key, level: 'watch', count: peak[field], day: peak.day });
    }
    const facts = {
      days: days.length,
      signups: days.reduce((sum, day) => sum + day.signups, 0),
      first_posts: days.reduce((sum, day) => sum + day.first_publications, 0),
      comments: days.reduce((sum, day) => sum + day.comments, 0),
      reports: days.reduce((sum, day) => sum + day.reports, 0),
      open_report_reasons: reports.reduce<Record<string, number>>((tally, report) => ({ ...tally, [report.reason]: (tally[report.reason] ?? 0) + 1 }), {}),
      warnings: signals,
    };
    const summary = await this.ask(`period:${language}:${JSON.stringify(facts)}`, activity_safety_prompt(facts, language), (raw) => clean_text(raw, 360));
    return { name: this.config.bot_name, level: level_of(signals), summary: summary || null, signals };
  }

  /** One model call per question every ten minutes, under a shared ceiling; null when it cannot answer. */
  private async ask<T>(key: string, prompt: ChatMessage[], read: (raw: string) => T): Promise<T | null> {
    if (!this.config.enabled) return null;
    const now = Date.now();
    const known = this.cache.get(key);
    try {
      if (known && now - known.at < CACHE_TTL_MS) return read(known.answer);
      this.calls = this.calls.filter((at) => now - at < 60_000);
      if (this.calls.length >= CALLS_PER_MINUTE) return null;
      this.calls.push(now);
      const answer = await this.client.chat(prompt, { temperature: 0.2, max_tokens: 1_500 });
      const result = read(answer);
      this.cache.set(key, { at: now, answer });
      if (this.cache.size > 50) this.cache.delete(this.cache.keys().next().value as string);
      return result;
    } catch (error) {
      this.logger.warn(`could not review: ${error instanceof Error ? error.message : 'unknown error'}`);
      return null;
    }
  }
}
