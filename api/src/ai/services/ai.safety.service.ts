import { AuditService } from '../../audit/services/audit.service.js';
import { SettingsService } from '../../settings/services/settings.service.js';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ActivityService } from '../../insights/services/activity.service.js';
import { ModerationService } from '../../moderation/services/moderation.service.js';
import { UsersService } from '../../identity/users/services/users.service.js';
import type { Post } from '../../posts/domain/post.domain.js';
import { AiClient, type ChatMessage } from '../client/ai.client.js';
import { AI_CONFIG } from '../config/ai.config.tokens.js';
import type { AiConfig } from '../config/ai.config.js';
import { audit_review_prompt, settings_review_prompt, account_safety_prompt, activity_safety_prompt, comment_safety_prompt, post_safety_prompt, report_safety_prompt } from './ai.persona.js';
import { parse_audit_reading, parse_settings_reading, type Reading, type SettingsSuggestion, parse_account_judgements, type AccountJudgement, parse_judgements, parse_review, type Judgement, type Verdict } from './ai.safety.util.js';
import { clean_text } from './ai.text.util.js';

const POSTS_REVIEWED = 20;
const EXCERPT_CHARS = 1_200;
/** One post on its own is read almost whole. */
const SINGLE_CHARS = 8_000;
const COMMENTS_REVIEWED = 20;
const REPORTS_REVIEWED = 10;
const AUDIT_REVIEWED = 50;
const ACCOUNTS_REVIEWED = 10;
const ACTIVITY_SAMPLE = 50;
const SAMPLES = 5;
const SAMPLE_CHARS = 300;
const REPORTED_CHARS = 3_000;
/** Comments already hidden from this person before suspension is worth suggesting for a minor breach. */
const REPEAT_AFTER = 2;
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

export type Action = 'hide_comment' | 'suspend_commenter' | 'hide_post' | 'suspend_post_author';

export interface Person { readonly id: string; readonly name: string }
export interface CommentFinding {
  readonly id: string;
  readonly level: 'high' | 'watch';
  readonly category: Verdict['category'];
  readonly reason: string;
  /** Suggestions only, worked out here from the verdict; staff carry them out. */
  readonly actions: readonly Action[];
  readonly hidden_before: number;
  readonly commenter: Person;
  readonly post: { readonly id: string; readonly title: string; readonly author: Person } | null;
}
export interface CommentSafety { readonly name: string; readonly level: Level; readonly summary: string | null; readonly reviewed: readonly string[]; readonly findings: readonly CommentFinding[] }

export interface ReportedItem { readonly type: 'post' | 'comment'; readonly id: string; readonly text: string; readonly author: Person; readonly visible: boolean; readonly version: number }
export interface ReportReview {
  readonly id: string;
  /** Null when the model could not judge this one. */
  readonly verdict: Judgement['verdict'] | null;
  readonly confidence: Judgement['confidence'];
  readonly reason: string;
  /** Null when the content is gone or no longer public. */
  readonly target: ReportedItem | null;
}
export interface ReportSafety { readonly name: string; readonly reviews: readonly ReportReview[] }

export interface AccountReview {
  readonly id: string;
  readonly name: string;
  readonly handle: string;
  readonly level: AccountJudgement['level'];
  readonly suggest: AccountJudgement['suggest'];
  readonly reason: string;
  readonly posts: number;
  readonly comments: number;
  readonly hidden: number;
  readonly reports: number;
}
export interface AccountSafety { readonly name: string; readonly judged: boolean; readonly accounts: readonly AccountReview[] }

export interface AuditSafety { readonly name: string; readonly level: Reading['level'] | null; readonly summary: string | null; readonly notes: readonly string[]; readonly actors: Readonly<Record<string, string>> }
export interface SettingsSafety { readonly name: string; readonly level: Reading['level'] | null; readonly summary: string | null; readonly suggestion: SettingsSuggestion }

const level_of = (items: readonly { level: 'high' | 'watch' }[]): Level => (items.some((item) => item.level === 'high') ? 'risk' : items.length > 0 ? 'watch' : 'safe');

/** Safety advice for staff. Reader reports and counts decide the warnings on their own; the model only adds to them. */
@Injectable()
export class AiSafetyService {
  private readonly logger = new Logger(AiSafetyService.name);
  private readonly client: AiClient;
  private readonly cache = new Map<string, { at: number; answer: string }>();
  private calls: number[] = [];

  constructor(@Inject(AI_CONFIG) private readonly config: AiConfig, private readonly moderation: ModerationService, private readonly activity: ActivityService, private readonly users: UsersService, private readonly audit: AuditService, private readonly settings: SettingsService) {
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

  async comments(status: 'pending' | 'visible' | 'hidden', language: string): Promise<CommentSafety> {
    const [rows, hidden] = await Promise.all([
      this.moderation.list_comments({ status, limit: COMMENTS_REVIEWED }),
      this.moderation.list_comments({ status: 'hidden', limit: QUEUE_CAP }),
    ]);
    const comments = rows.slice(0, COMMENTS_REVIEWED).filter((row) => row.body);
    const posts = new Map<string, Post | null>();
    await Promise.all([...new Set(comments.map((row) => row.post_id))].map(async (id) => posts.set(id, await this.moderation.get_post(id).catch(() => null))));
    const offered = comments.map((row) => ({ post: posts.get(row.post_id)?.live ? `${posts.get(row.post_id)!.live!.title}. ${posts.get(row.post_id)!.live!.excerpt}` : '(no longer public)', comment: row.body! }));
    const review = offered.length > 0
      ? await this.ask(`comments:${language}:${comments.map((row) => `${row._id}.${row.version}`).join(',')}`, comment_safety_prompt(offered, language), (raw) => parse_review(raw, offered.length))
      : null;

    const person = async (id: string): Promise<Person> => ({ id, name: (await this.users.find_by_id(id))?.display_name ?? 'Unknown' });
    const findings = await Promise.all((review?.verdicts ?? []).map(async (verdict): Promise<CommentFinding> => {
      const comment = comments[verdict.n - 1]!;
      const post = posts.get(comment.post_id);
      const hidden_before = hidden.filter((row) => row.author_id === comment.author_id && row._id !== comment._id).length;
      const serious = verdict.level === 'high' && ['spam', 'scam', 'abuse', 'illegal'].includes(verdict.category);
      const actions: Action[] = [];
      if (comment.status !== 'hidden') actions.push('hide_comment');
      if (serious || hidden_before >= REPEAT_AFTER) actions.push('suspend_commenter');
      if (verdict.post_violates && post?.live) {
        if (post.status === 'published') actions.push('hide_post');
        if (verdict.level === 'high') actions.push('suspend_post_author');
      }
      return {
        id: comment._id, level: verdict.level, category: verdict.category, reason: verdict.reason, actions, hidden_before,
        commenter: await person(comment.author_id),
        post: post?.live ? { id: post._id, title: post.live.title, author: await person(post.author_id) } : null,
      };
    }));
    return { name: this.config.bot_name, level: level_of(findings), summary: review?.summary || null, reviewed: review ? comments.map((row) => row._id) : [], findings };
  }

  /** Sets each open report beside what was reported and says whether the content really breaks the rules. */
  async reports(language: string): Promise<ReportSafety> {
    const open = (await this.moderation.list_reports({ status: 'open', limit: REPORTS_REVIEWED })).slice(0, REPORTS_REVIEWED);
    const targets = await Promise.all(open.map((report) => this.reported(report.target_type, report.target_id)));
    const offered = open.flatMap((report, index) => (targets[index] ? [{ id: report._id, claimed: report.reason, note: report.detail ?? '(none)', content: targets[index]!.text }] : []));
    const judged = offered.length > 0
      ? await this.ask(`reports:${language}:${offered.map((item) => item.id).join(',')}:${targets.map((target) => target?.version ?? 0).join(',')}`, report_safety_prompt(offered, language), (raw) => parse_judgements(raw, offered.length))
      : null;
    const by_report = new Map((judged ?? []).map((judgement) => [offered[judgement.n - 1]!.id, judgement]));
    return {
      name: this.config.bot_name,
      reviews: open.map((report, index) => {
        const judgement = by_report.get(report._id);
        return { id: report._id, verdict: judgement?.verdict ?? null, confidence: judgement?.confidence ?? 'low', reason: judgement?.reason ?? '', target: targets[index] ?? null };
      }),
    };
  }

  /** Looks at whoever wrote recently or was reported, and says which accounts staff should look at. Staff and the AI are left out. */
  async accounts(language: string): Promise<AccountSafety> {
    const [published, taken_down, visible, pending, hidden, open] = await Promise.all([
      this.moderation.list_posts({ status: 'published', limit: ACTIVITY_SAMPLE }),
      this.moderation.list_posts({ status: 'hidden', limit: ACTIVITY_SAMPLE }),
      this.moderation.list_comments({ status: 'visible', limit: ACTIVITY_SAMPLE }),
      this.moderation.list_comments({ status: 'pending', limit: ACTIVITY_SAMPLE }),
      this.moderation.list_comments({ status: 'hidden', limit: ACTIVITY_SAMPLE }),
      this.moderation.list_reports({ status: 'open', limit: ACTIVITY_SAMPLE }),
    ]);
    const seen = new Map<string, { posts: number; comments: number; hidden: number; reports: number; samples: string[] }>();
    const of = (id: string) => seen.get(id) ?? seen.set(id, { posts: 0, comments: 0, hidden: 0, reports: 0, samples: [] }).get(id)!;
    const owners = new Map<string, string>();
    for (const post of [...taken_down, ...published]) {
      if (!post.live) continue;
      const entry = of(post.author_id);
      const down = post.status === 'hidden';
      entry.posts += 1;
      if (down) entry.hidden += 1;
      entry.samples.push(`${down ? '[hidden] ' : ''}${post.live.title}. ${post.live.plain_text}`.slice(0, SAMPLE_CHARS));
      owners.set(post._id, post.author_id);
    }
    for (const comment of [...hidden, ...pending, ...visible]) {
      const entry = of(comment.author_id);
      const down = comment.status === 'hidden';
      entry.comments += 1;
      if (down) entry.hidden += 1;
      if (comment.body) entry.samples.push(`${down ? '[hidden] ' : ''}${comment.body}`.slice(0, SAMPLE_CHARS));
      owners.set(comment._id, comment.author_id);
    }
    for (const report of open) {
      const owner = owners.get(report.target_id);
      if (owner) of(owner).reports += 1;
    }

    const ranked = [...seen.entries()].sort(([, a], [, b]) => b.hidden + b.reports - (a.hidden + a.reports));
    const people = (await Promise.all(ranked.slice(0, ACCOUNTS_REVIEWED * 2).map(async ([id, facts]) => ({ user: await this.users.find_by_id(id), facts }))))
      .filter((entry) => entry.user && !entry.user.is_ai && entry.user.role !== 'admin' && entry.user.role !== 'editor' && entry.user.status === 'active')
      .slice(0, ACCOUNTS_REVIEWED);
    const offered = people.map(({ facts }) => ({ facts: `${facts.posts} posts, ${facts.comments} comments, ${facts.hidden} hidden by moderators, ${facts.reports} open reports`, writing: facts.samples.slice(0, SAMPLES).join(' | ') }));
    const judged = offered.length > 0
      ? await this.ask(`accounts:${language}:${people.map(({ user }) => user!._id).join(',')}:${offered.map((item) => item.facts).join(';')}`, account_safety_prompt(offered, language), (raw) => parse_account_judgements(raw, offered.length))
      : [];
    return {
      name: this.config.bot_name,
      judged: judged !== null,
      accounts: (judged ?? []).map((judgement) => {
        const { user, facts } = people[judgement.n - 1]!;
        const { samples: _, ...counts } = facts;
        return { id: user!._id, name: user!.display_name, handle: user!.handle, level: judgement.level, suggest: judgement.suggest, reason: judgement.reason, ...counts };
      }),
    };
  }

  /** Reads the latest staff actions for an admin, and names who did them. */
  async audit_log(language: string): Promise<AuditSafety> {
    const rows = (await this.audit.list({ limit: AUDIT_REVIEWED })).slice(0, AUDIT_REVIEWED);
    const ids = [...new Set(rows.map((row) => row.actor_id))];
    const people = await Promise.all(ids.map((id) => this.users.find_by_id(id)));
    const actors = Object.fromEntries(ids.flatMap((id, index) => (people[index] ? [[id, people[index]!.display_name]] : [])));
    // The model gets roles, not names: enough to spot one person doing a lot.
    const alias = (id: string) => (people[ids.indexOf(id)]?.is_ai ? 'the AI' : `staff ${ids.indexOf(id) + 1}`);
    const lines = rows.map((row) => `${row.created_at.toISOString().slice(0, 16)} ${alias(row.actor_id)} ${row.action} ${row.target_type}: ${row.reason.slice(0, 120)}`);
    const reading = await this.ask(`audit:${language}:${rows[0]?._id ?? ''}`, audit_review_prompt(lines, language), parse_audit_reading);
    return { name: this.config.bot_name, level: reading?.level ?? null, summary: reading?.summary || null, notes: reading?.notes ?? [], actors };
  }

  /** Sets the settings beside the last week and suggests changes; an admin still saves them. */
  async settings_check(language: string): Promise<SettingsSafety> {
    const today = new Date(new Date().toISOString().slice(0, 10));
    const [current, days, reports, pending, hidden] = await Promise.all([
      this.settings.get(),
      this.activity.daily(new Date(today.getTime() - 6 * 86_400_000), today),
      this.moderation.list_reports({ status: 'open', limit: QUEUE_CAP }),
      this.moderation.list_comments({ status: 'pending', limit: QUEUE_CAP }),
      this.moderation.list_comments({ status: 'hidden', limit: QUEUE_CAP }),
    ]);
    const { site_name, description, registration_open, comments_open, version } = current;
    const total = (field: 'signups' | 'comments' | 'first_publications' | 'reports') => days.reduce((sum, day) => sum + day[field], 0);
    const facts = `${total('signups')} sign-ups, ${total('first_publications')} first posts, ${total('comments')} comments, ${total('reports')} reports; ${reports.length} reports open, ${pending.length} comments waiting, ${hidden.length} comments hidden`;
    const reading = await this.ask(`settings:${language}:${version}:${facts}`, settings_review_prompt(JSON.stringify({ site_name, description, registration_open, comments_open }), facts, language), parse_settings_reading);
    // Only what would actually change is suggested.
    const suggestion = Object.fromEntries(Object.entries(reading?.suggestion ?? {}).filter(([key, value]) => current[key as keyof SettingsSuggestion] !== value)) as SettingsSuggestion;
    return { name: this.config.bot_name, level: reading?.level ?? null, summary: reading?.summary || null, suggestion };
  }

  private async reported(type: 'post' | 'comment', id: string): Promise<ReportedItem | null> {
    const found = type === 'post' ? await this.moderation.get_post(id).catch(() => null) : await this.moderation.get_comment(id).catch(() => null);
    if (!found) return null;
    const post = 'live' in found ? found : null;
    const text = post ? `${post.live!.title}. ${post.live!.plain_text}`.slice(0, REPORTED_CHARS) : ((found as { body?: string }).body ?? '');
    const author = await this.users.find_by_id(found.author_id);
    return { type, id, text, author: { id: found.author_id, name: author?.display_name ?? 'Unknown' }, visible: found.status === (post ? 'published' : 'visible'), version: found.version };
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
      const answer = await this.client.chat(prompt, { temperature: 0.2, max_tokens: 2_500 });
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
