import { Inject, Injectable, Logger } from '@nestjs/common';
import { ActivityService } from '../../insights/services/activity.service.js';
import { ModerationService } from '../../moderation/services/moderation.service.js';
import { AiClient, type ChatMessage } from '../client/ai.client.js';
import { AI_CONFIG } from '../config/ai.config.tokens.js';
import type { AiConfig } from '../config/ai.config.js';
import { briefing_prompt, console_chat_prompt } from './ai.persona.js';

const DAY_MS = 86_400_000;
const WEEK = 7;
const QUEUE_CAP = 50;
const CACHE_TTL_MS = 10 * 60 * 1000;
const TEXT_MAX = 600;
/** A ceiling on chat calls for the whole staff: every call costs money. */
const CHATS_PER_MINUTE = 15;

export interface BriefingFacts {
  readonly open_reports: number;
  readonly pending_comments: number;
  /** True when either queue holds more than the number shown. */
  readonly more: boolean;
  readonly oldest_report_hours: number;
  readonly week: { readonly signups: number; readonly first_posts: number; readonly comments: number; readonly reports: number };
  readonly previous_week: BriefingFacts['week'];
}

export interface Briefing {
  readonly name: string;
  /** Null when the model is off or did not answer; the facts still stand. */
  readonly text: string | null;
  readonly facts: BriefingFacts;
}

@Injectable()
export class AiBriefingService {
  private readonly logger = new Logger(AiBriefingService.name);
  private readonly client: AiClient;
  private readonly cache = new Map<string, { at: number; text: string }>();
  private chats: number[] = [];

  constructor(@Inject(AI_CONFIG) private readonly config: AiConfig, private readonly moderation: ModerationService, private readonly activity: ActivityService) {
    this.client = new AiClient(config);
  }

  async brief(part: string, language: string): Promise<Briefing> {
    const facts = await this.facts();
    return { name: this.config.bot_name, facts, text: await this.write(facts, part, language) };
  }

  /** Answers a staff question from the same numbers; null when the model is off, busy or failing. */
  async answer(history: readonly ChatMessage[], language: string): Promise<{ text: string | null }> {
    const now = Date.now();
    this.chats = this.chats.filter((at) => now - at < 60_000);
    if (!this.config.enabled || this.chats.length >= CHATS_PER_MINUTE) return { text: null };
    this.chats.push(now);
    try {
      const text = await this.client.chat(console_chat_prompt(await this.facts(), history, language), { temperature: 0.6, max_tokens: 600 });
      return { text: text.slice(0, TEXT_MAX) };
    } catch (error) {
      this.logger.warn(`could not answer: ${error instanceof Error ? error.message : 'unknown error'}`);
      return { text: null };
    }
  }

  private async facts(): Promise<BriefingFacts> {
    const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
    const [reports, comments, days] = await Promise.all([
      this.moderation.list_reports({ status: 'open', limit: QUEUE_CAP }),
      this.moderation.list_comments({ status: 'pending', limit: QUEUE_CAP }),
      this.activity.daily(new Date(today.getTime() - (WEEK * 2 - 1) * DAY_MS), today),
    ]);
    const total = (rows: typeof days) => rows.reduce(
      (sum, day) => ({ signups: sum.signups + day.signups, first_posts: sum.first_posts + day.first_publications, comments: sum.comments + day.comments, reports: sum.reports + day.reports }),
      { signups: 0, first_posts: 0, comments: 0, reports: 0 },
    );
    const oldest = Math.min(Date.now(), ...reports.map((report) => report.created_at.getTime()));
    return {
      open_reports: Math.min(reports.length, QUEUE_CAP), pending_comments: Math.min(comments.length, QUEUE_CAP),
      more: reports.length > QUEUE_CAP || comments.length > QUEUE_CAP,
      oldest_report_hours: Math.floor((Date.now() - oldest) / 3_600_000),
      week: total(days.slice(-WEEK)), previous_week: total(days.slice(0, -WEEK)),
    };
  }

  /** One model call per language and set of numbers every ten minutes. */
  private async write(facts: BriefingFacts, part: string, language: string): Promise<string | null> {
    if (!this.config.enabled) return null;
    const key = `${language}:${part}:${JSON.stringify(facts)}`;
    const known = this.cache.get(key);
    if (known && Date.now() - known.at < CACHE_TTL_MS) return known.text;
    try {
      const text = (await this.client.chat(briefing_prompt(facts, part, language), { temperature: 0.7, max_tokens: 600 })).slice(0, TEXT_MAX);
      this.cache.set(key, { at: Date.now(), text });
      if (this.cache.size > 20) this.cache.delete(this.cache.keys().next().value as string);
      return text;
    } catch (error) {
      this.logger.warn(`could not brief: ${error instanceof Error ? error.message : 'unknown error'}`);
      return null;
    }
  }
}
