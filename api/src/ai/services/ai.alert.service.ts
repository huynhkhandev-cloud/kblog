import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { Mailer } from '@nestjs/mail';
import { UsersService } from '../../identity/users/services/users.service.js';
import { ModerationService } from '../../moderation/services/moderation.service.js';
import { AiClient, type ChatMessage } from '../client/ai.client.js';
import { AI_CONFIG } from '../config/ai.config.tokens.js';
import type { AiConfig } from '../config/ai.config.js';
import { AiActionsRepository } from '../repositories/ai.actions.repository.js';
import { comment_safety_prompt, post_safety_prompt } from './ai.persona.js';
import { parse_review, type Verdict } from './ai.safety.util.js';

const LOOK_BACK = 20;
const BATCH = 10;
const POST_CHARS = 3_000;
const QUOTE_CHARS = 240;
const SEND_TIMEOUT_MS = 30_000;
const LANGUAGE = 'Vietnamese';
const CATEGORY_NAMES: Record<Verdict['category'], string> = { spam: 'Spam', scam: 'Lừa đảo', abuse: 'Xúc phạm', personal_data: 'Lộ thông tin cá nhân', unsafe: 'Nội dung không an toàn', illegal: 'Phạm pháp' };

interface Item { readonly key: string; readonly kind: 'post' | 'comment'; readonly author_id: string; readonly link: string; readonly title: string; readonly text: string }
interface Hit { readonly item: Item; readonly verdict: Verdict }

/** Links in reported text are broken so that nobody follows one from the mail. */
const quote = (text: string): string => text.replace(/\s+/g, ' ').replace(/https?:\/\//gi, 'hxxp://').replace(/www\./gi, 'www[.]').slice(0, QUOTE_CHARS);

/**
 * Reads new and edited posts and comments inside the API process and mails what breaks the rules. It only
 * reports: hiding and suspending stay with staff. Each version is judged once, recorded in `ai_actions`.
 */
@Injectable()
export class AiAlertService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(AiAlertService.name);
  private readonly client: AiClient;
  private timer: NodeJS.Timeout | undefined;
  private stopped = false;

  constructor(
    @Inject(AI_CONFIG) private readonly config: AiConfig,
    private readonly actions: AiActionsRepository,
    private readonly moderation: ModerationService,
    private readonly users: UsersService,
    private readonly mailer: Mailer,
  ) {
    this.client = new AiClient(config);
  }

  onApplicationBootstrap(): void {
    if (!this.config.enabled || !this.config.alert_to) return;
    this.logger.log(`Safety scan on, one pass every ${this.config.scan_seconds}s`);
    this.schedule(15_000);
  }

  onApplicationShutdown(): void {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  private schedule(delay_ms: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.scan().catch((error: unknown) => this.logger.warn(`scan failed: ${error instanceof Error ? error.name : 'unknown error'}`)).finally(() => this.schedule(this.config.scan_seconds * 1000)), delay_ms);
    this.timer.unref();
  }

  /** One pass: judge what has not been judged, then send at most one mail. */
  async scan(): Promise<void> {
    const [posts, visible, pending] = await Promise.all([
      this.moderation.list_posts({ status: 'published', limit: LOOK_BACK }),
      this.moderation.list_comments({ status: 'visible', limit: LOOK_BACK }),
      this.moderation.list_comments({ status: 'pending', limit: LOOK_BACK }),
    ]);
    const post_items: Item[] = posts.filter((post) => post.live).map((post) => ({
      key: `post:${post._id}:${post.live_updated_at?.getTime() ?? 0}`, kind: 'post', author_id: post.author_id,
      link: `${this.config.console_url}/posts/${post._id}`, title: post.live!.title, text: post.live!.plain_text.slice(0, POST_CHARS),
    }));
    const titles = new Map(posts.map((post) => [post._id, post.live?.title ?? '']));
    const comment_items: Item[] = [...pending, ...visible].filter((comment) => comment.body).map((comment) => ({
      key: `comment:${comment._id}:${comment.version}`, kind: 'comment', author_id: comment.author_id,
      link: `${this.config.console_url}/comments`, title: titles.get(comment.post_id) ?? '', text: comment.body!,
    }));

    const hits = [
      ...await this.judge(post_items, (items) => post_safety_prompt(items, LANGUAGE)),
      ...await this.judge(comment_items, (items) => comment_safety_prompt(items.map((item) => ({ post: item.title, comment: item.text })), LANGUAGE)),
    ];
    if (hits.length > 0) await this.mail(hits);
  }

  private async judge(items: readonly Item[], prompt: (batch: readonly Item[]) => ChatMessage[]): Promise<Hit[]> {
    const batch: Item[] = [];
    for (const item of items) {
      if (batch.length === BATCH) break;
      if (await this.actions.claim('scan', item.key, new Date())) batch.push(item);
    }
    if (batch.length === 0) return [];
    try {
      const answer = await this.client.chat(prompt(batch), { temperature: 0.1, max_tokens: 2_500 });
      return parse_review(answer, batch.length).verdicts.map((verdict) => ({ item: batch[verdict.n - 1]!, verdict }));
    } catch (error) {
      // Nothing was judged, so it is all looked at again next pass.
      await Promise.all(batch.map((item) => this.actions.release('scan', item.key)));
      this.logger.warn(`could not judge: ${error instanceof Error ? error.name : 'unknown error'}`);
      return [];
    }
  }

  private async mail(hits: readonly Hit[]): Promise<void> {
    const blocks = await Promise.all(hits.map(async ({ item, verdict }, index) => {
      const author = await this.users.find_by_id(item.author_id);
      return [
        `${index + 1}. ${item.kind === 'post' ? 'Bài viết' : 'Bình luận'} · ${CATEGORY_NAMES[verdict.category]} · mức ${verdict.level === 'high' ? 'nghiêm trọng' : 'cần xem'}`,
        `   Người đăng: ${author?.display_name ?? 'Unknown'} (@${author?.handle ?? 'unknown'})`,
        item.title ? `   Bài: ${quote(item.title)}` : '',
        `   Trích: "${quote(item.text)}"`,
        verdict.reason ? `   Kati: ${quote(verdict.reason)}` : '',
        `   Xem: ${item.link}`,
      ].filter(Boolean).join('\n');
    }));
    try {
      await this.mailer.send({
        to: this.config.alert_to!,
        subject: `[kbog] ${this.config.bot_name} phát hiện ${hits.length} nội dung vi phạm`,
        text: `${blocks.join('\n\n')}\n\nĐây là đánh giá của AI, có thể sai. Chưa có gì bị ẩn hay khoá; bạn kiểm tra rồi quyết định.`,
        retry: false,
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
      this.logger.log(`safety alert mailed for ${hits.length} item(s)`);
    } catch (error) {
      await Promise.all(hits.map(({ item }) => this.actions.release('scan', item.key)));
      this.logger.warn(`could not mail the alert: ${error instanceof Error ? error.name : 'unknown error'}`);
    }
  }
}
