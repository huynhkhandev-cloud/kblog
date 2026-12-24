import { Inject, Injectable, Logger, ServiceUnavailableException, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { AuditService } from '../../audit/services/audit.service.js';
import { FollowsRepository } from '../../follows/repositories/follows.repository.js';
import { UsersService } from '../../identity/users/services/users.service.js';
import { new_uuid_v7 } from '../../platform/id/uuid.v7.util.js';
import { base_slug } from '../../posts/render/slug.util.js';
import { PostsRepository } from '../../posts/repositories/posts.repository.js';
import type { Term, TermKind } from '../../taxonomy/domain/term.domain.js';
import { TermsRepository } from '../../taxonomy/repositories/terms.repository.js';
import { TermsService } from '../../taxonomy/services/terms.service.js';
import { AiClient } from '../client/ai.client.js';
import { AI_CONFIG } from '../config/ai.config.tokens.js';
import type { AiConfig } from '../config/ai.config.js';
import { AiDelegationRepository, type Curation, type TermChange } from '../repositories/ai.delegation.repository.js';
import { terms_prompt } from './ai.persona.js';
import { parse_term_plan } from './ai.safety.util.js';

const EVERY_MS = 6 * 3_600_000;
const YOUNG_MS = 24 * 3_600_000;
const MOST: Record<TermKind, number> = { category: 15, tag: 60 };
/** The news writer files under this when nothing else fits. */
const KEPT_SLUG = 'general';
const KINDS: readonly TermKind[] = ['category', 'tag'];

/**
 * Lets the AI look after categories and tags: it adds, renames and removes them without asking. A term that
 * posts or followers still use is only retired, so nothing that exists breaks; an unused one is deleted.
 */
@Injectable()
export class AiCuratorService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(AiCuratorService.name);
  private readonly client: AiClient;
  private readonly running = new Set<TermKind>();
  private timer: NodeJS.Timeout | undefined;
  private stopped = false;

  constructor(
    @Inject(AI_CONFIG) private readonly config: AiConfig,
    private readonly state: AiDelegationRepository,
    private readonly terms: TermsRepository,
    private readonly catalogue: TermsService,
    private readonly posts: PostsRepository,
    private readonly follows: FollowsRepository,
    private readonly users: UsersService,
    private readonly audit: AuditService,
  ) {
    this.client = new AiClient(config);
  }

  onApplicationBootstrap(): void {
    if (this.config.enabled) this.schedule(60_000);
  }

  onApplicationShutdown(): void {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  private schedule(delay_ms: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.due().finally(() => this.schedule(3_600_000)), delay_ms);
    this.timer.unref();
  }

  private async due(): Promise<void> {
    for (const kind of KINDS) {
      try {
        const { enabled, last_at } = await this.state.curation(kind);
        if (enabled && (!last_at || Date.now() - last_at.getTime() >= EVERY_MS)) await this.curate(kind);
      } catch (error) {
        this.logger.warn(`could not look after ${kind}: ${error instanceof Error ? error.name : 'unknown error'}`);
      }
    }
  }

  read(kind: TermKind): Promise<Curation> {
    return this.state.curation(kind);
  }

  async set(kind: TermKind, enabled: boolean, by: string, request_id: string): Promise<Curation> {
    await this.state.save_curation(kind, { enabled });
    await this.audit.record({ actor_id: by, request_id, action: 'set_ai_curation', target_type: 'settings', target_id: `ai_${kind}`, reason: enabled ? 'AI may manage these' : 'AI management turned off' });
    return this.state.curation(kind);
  }

  /** One round: ask, then apply. A change that no longer fits is skipped. */
  async curate(kind: TermKind): Promise<Curation> {
    if (!this.config.enabled) throw new ServiceUnavailableException({ code: 'ai_off', message: 'The AI is turned off.' });
    if (this.running.has(kind)) return this.state.curation(kind);
    this.running.add(kind);
    try {
      const [known, published] = await Promise.all([this.terms.find({ kind, limit: 100 }), this.posts.find_staff({ status: 'published', limit: 50 })]);
      const uses = await Promise.all(known.map((term) => this.posts.count_by_term(kind, term._id)));
      const lines = known.map((term, index) => `${index + 1}. ${term.name} (${term.status}, used by ${uses[index]} posts)`);
      const titles = published.flatMap((post) => (post.live ? [post.live.title] : []));
      const plan = parse_term_plan(await this.client.chat(terms_prompt(kind, lines, titles, this.config.languages[0] ?? 'Vietnamese'), { temperature: 0.7, max_tokens: 2_000 }), known.length);

      const bot = await this.users.ensure_ai_writer({ email: this.config.bot_email, display_name: this.config.bot_name });
      const done: TermChange[] = [];
      const attempt = async (change: () => Promise<TermChange | null>) => {
        try {
          const made = await change();
          if (made) done.push(made);
        } catch (error) {
          this.logger.warn(`skipped a ${kind} change: ${error instanceof Error ? error.name : 'unknown error'}`);
        }
      };
      const why = (reason: string) => `${this.config.bot_name}: ${reason || 'tidying the list'}`;

      for (const item of plan.remove) await attempt(() => this.drop(kind, known[item.n - 1]!, why(item.reason), item.reason, bot._id));
      for (const item of plan.rename) {
        const term = known[item.n - 1]!;
        // The catch-all keeps its name: renaming it would relabel every unsorted post.
        if (term.name === item.name || term.slug === KEPT_SLUG) continue;
        await attempt(async () => {
          await this.catalogue.change(term._id, { name: item.name, version: term.version, reason: why(item.reason) }, bot._id, new_uuid_v7());
          return { action: 'renamed', name: item.name, from: term.name, reason: item.reason };
        });
      }
      let active = known.filter((term) => term.status === 'active').length - done.filter((change) => change.action !== 'renamed').length;
      for (const item of plan.create) {
        const slug = base_slug(item.name);
        if (active >= MOST[kind] || slug === 'post' || (await this.terms.find_by_slug(kind, slug))) continue;
        await attempt(async () => {
          await this.catalogue.create({ kind, slug, name: item.name, reason: why(item.reason) }, bot._id, new_uuid_v7());
          active += 1;
          return { action: 'created', name: item.name, reason: item.reason };
        });
      }
      await this.state.save_curation(kind, { last_at: new Date(), changes: done });
      if (done.length > 0) this.logger.log(`${kind}: ${done.length} change(s)`);
      return this.state.curation(kind);
    } finally {
      this.running.delete(kind);
    }
  }

  private async drop(kind: TermKind, term: Term, audit_reason: string, reason: string, actor_id: string): Promise<TermChange | null> {
    // A new term gets a day to be used before it can go again.
    if (term.slug === KEPT_SLUG || Date.now() - term.created_at.getTime() < YOUNG_MS) return null;
    const used = (await this.posts.count_by_term(kind, term._id)) > 0 || (kind === 'tag' && (await this.follows.count_followers('tag', term._id)) > 0);
    if (used) {
      if (term.status === 'retired') return null;
      await this.catalogue.change(term._id, { status: 'retired', version: term.version, reason: audit_reason }, actor_id, new_uuid_v7());
      return { action: 'retired', name: term.name, reason };
    }
    if (!(await this.terms.remove(term._id, term.version))) return null;
    await this.audit.record({ actor_id, action: 'delete_term', target_type: 'term', target_id: term._id, reason: audit_reason, request_id: new_uuid_v7() });
    return { action: 'deleted', name: term.name, reason };
  }
}
