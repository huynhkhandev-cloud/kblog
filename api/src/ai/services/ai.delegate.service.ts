import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { Mailer } from '@nestjs/mail';
import { AuditService } from '../../audit/services/audit.service.js';
import { UsersService } from '../../identity/users/services/users.service.js';
import { ModerationService } from '../../moderation/services/moderation.service.js';
import { new_uuid_v7 } from '../../platform/id/uuid.v7.util.js';
import { AI_CONFIG } from '../config/ai.config.tokens.js';
import type { AiConfig } from '../config/ai.config.js';
import { AiDelegationRepository, type Delegation } from '../repositories/ai.delegation.repository.js';
import { AiActionsRepository } from '../repositories/ai.actions.repository.js';
import { AiSafetyService, type ReportReview } from './ai.safety.service.js';

const HIDES_PER_PASS = 3;
const SEND_TIMEOUT_MS = 30_000;

/**
 * When an admin delegates, the AI hides reported content that plainly breaks the rules. Hiding is all it may
 * do: it can be undone. Closing a report and suspending an account stay with people, and every hide is audited
 * and mailed.
 */
@Injectable()
export class AiDelegateService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(AiDelegateService.name);
  private timer: NodeJS.Timeout | undefined;
  private stopped = false;

  constructor(
    @Inject(AI_CONFIG) private readonly config: AiConfig,
    private readonly delegation: AiDelegationRepository,
    private readonly safety: AiSafetyService,
    private readonly moderation: ModerationService,
    private readonly users: UsersService,
    private readonly audit: AuditService,
    private readonly mailer: Mailer,
    private readonly actions: AiActionsRepository,
  ) {}

  read(): Promise<Delegation> {
    return this.delegation.read();
  }

  async set(enabled: boolean, by: string, request_id: string): Promise<Delegation> {
    await this.delegation.set(enabled, by, new Date());
    await this.audit.record({ actor_id: by, request_id, action: 'set_ai_delegation', target_type: 'settings', target_id: 'ai_reports', reason: enabled ? 'AI may hide reported content' : 'AI delegation turned off' });
    return this.delegation.read();
  }

  onApplicationBootstrap(): void {
    if (this.config.enabled) this.schedule(30_000);
  }

  onApplicationShutdown(): void {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  private schedule(delay_ms: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.act().catch((error: unknown) => this.logger.warn(`delegated pass failed: ${error instanceof Error ? error.name : 'unknown error'}`)).finally(() => this.schedule(this.config.scan_seconds * 1000)), delay_ms);
    this.timer.unref();
  }

  /** One pass over the open reports; only a confident "valid" on content still public is acted on. */
  async act(): Promise<void> {
    if (!(await this.delegation.read()).enabled) return;
    const { reviews } = await this.safety.reports('Vietnamese');
    const clear = reviews.filter((review) => review.verdict === 'valid' && review.confidence === 'high' && review.target?.visible);
    if (clear.length === 0) return;
    const bot = await this.users.ensure_ai_writer({ email: this.config.bot_email, display_name: this.config.bot_name });
    const done: ReportReview[] = [];
    for (const review of clear) {
      if (done.length === HIDES_PER_PASS) break;
      const { type, id, version } = review.target!;
      // Once only: a person who puts it back must not find it hidden again.
      const key = `hide:${type}:${id}`;
      if (!(await this.actions.claim('scan', key, new Date()))) continue;
      const input = { action: 'hide' as const, version, reason: `${this.config.bot_name} (uỷ quyền): ${review.reason}`.slice(0, 500) };
      try {
        const actor = { id: bot._id, request_id: new_uuid_v7() };
        await (type === 'post' ? this.moderation.decide_post(id, input, actor) : this.moderation.decide_comment(id, input, actor));
        done.push(review);
      } catch (error) {
        // Changed meanwhile, or the bot's own content: left for a person.
        await this.actions.release('scan', key);
        this.logger.warn(`left for staff: ${error instanceof Error ? error.name : 'unknown error'}`);
      }
    }
    if (done.length > 0 && this.config.alert_to) await this.tell(done);
  }

  private async tell(done: readonly ReportReview[]): Promise<void> {
    const lines = done.map((review, index) => {
      const target = review.target!;
      const link = target.type === 'post' ? `${this.config.console_url}/posts/${target.id}` : `${this.config.console_url}/comments`;
      return `${index + 1}. Đã ẩn ${target.type === 'post' ? 'bài viết' : 'bình luận'} của ${target.author.name}\n   Lý do: ${review.reason}\n   Xem hoặc hoàn tác: ${link}`;
    });
    await this.mailer.send({
      to: this.config.alert_to!,
      subject: `[kbog] ${this.config.bot_name} đã ẩn ${done.length} nội dung theo uỷ quyền`,
      text: `${lines.join('\n\n')}\n\nBáo cáo vẫn đang mở để bạn đóng. Chưa tài khoản nào bị khoá.`,
      retry: false,
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    }).catch((error: unknown) => this.logger.warn(`could not mail: ${error instanceof Error ? error.name : 'unknown error'}`));
  }
}
