import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { CommentsRepository } from '../../community/repositories/comments.repository.js';
import { CommentsService } from '../../community/services/comments.service.js';
import { InteractionsService } from '../../community/services/interactions.service.js';
import { UsersService } from '../../identity/users/services/users.service.js';
import type { User } from '../../identity/domain/user.domain.js';
import { PostsRepository } from '../../posts/repositories/posts.repository.js';
import { PostsService } from '../../posts/services/posts.service.js';
import type { Term, TermKind } from '../../taxonomy/domain/term.domain.js';
import { new_uuid_v7 } from '../../platform/id/uuid.v7.util.js';
import { base_slug } from '../../posts/render/slug.util.js';
import { TermsRepository } from '../../taxonomy/repositories/terms.repository.js';
import { AiClient } from '../client/ai.client.js';
import { AI_CONFIG } from '../config/ai.config.tokens.js';
import type { AiConfig } from '../config/ai.config.js';
import { read_feed, type NewsItem } from '../feeds/feed.reader.js';
import { AiActionsRepository } from '../repositories/ai.actions.repository.js';
import { news_post_prompt, reply_prompt, tease_prompt } from './ai.persona.js';
import { clean_text, parse_draft } from './ai.text.util.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const REPLY_WINDOW_MS = 48 * 60 * 60 * 1000;
const COMMENT_MAX = 400;
const CANDIDATE_POSTS = 20;

const digest = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 32);
const pick_random = <T>(items: readonly T[]): T[] => [...items].sort(() => Math.random() - 0.5);

/** One pass of the AI writer: answer comments, drop in on other people's posts, publish a news take. */
@Injectable()
export class AiActivityService {
  private readonly logger = new Logger(AiActivityService.name);
  private readonly client: AiClient;

  constructor(
    @Inject(AI_CONFIG) private readonly config: AiConfig,
    private readonly users: UsersService,
    private readonly posts: PostsService,
    private readonly posts_repo: PostsRepository,
    private readonly comments: CommentsService,
    private readonly comments_repo: CommentsRepository,
    private readonly interactions: InteractionsService,
    private readonly terms: TermsRepository,
    private readonly actions: AiActionsRepository,
  ) {
    this.client = new AiClient(config);
  }

  async tick(): Promise<void> {
    const bot = await this.users.ensure_ai_writer({ email: this.config.bot_email, display_name: this.config.bot_name });
    await this.guarded('reply to comments', () => this.reply_to_comments(bot));
    await this.guarded('visit a post', () => this.roam(bot));
    await this.guarded('publish a news post', () => this.post_news(bot));
  }

  private async guarded(label: string, work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (error) {
      this.logger.warn(`could not ${label}: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  /** Comments and replies use the first configured language; only news posts rotate through the list. */
  private get language(): string {
    return this.config.languages[0] ?? 'Vietnamese';
  }

  private async used_today(kind: 'post' | 'comment' | 'reply'): Promise<number> {
    return this.actions.count_since(kind, new Date(Date.now() - DAY_MS));
  }

  /** Runs `work` under a claim: a failure gives the claim back so a later tick can try again. */
  private async claimed(kind: 'post' | 'comment' | 'reply' | 'like', key: string, work: () => Promise<void>): Promise<boolean> {
    if (!(await this.actions.claim(kind, key, new Date()))) return false;
    try {
      await work();
    } catch (error) {
      await this.actions.release(kind, key);
      throw error;
    }
    return true;
  }

  private async reply_to_comments(bot: User): Promise<void> {
    let left = this.config.replies_per_day - (await this.used_today('reply'));
    if (left <= 0) return;
    // Every recent post, not only the bot's own: people expect an answer wherever they comment.
    const recent = await this.posts_repo.find_public({ limit: CANDIDATE_POSTS });
    const since = Date.now() - REPLY_WINDOW_MS;
    for (const post of recent) {
      const found = await this.comments_repo.find_visible({ post_id: post._id, limit: 20 });
      for (const comment of found) {
        if (left <= 0) return;
        if (comment.author_id === bot._id || !comment.body || comment.created_at.getTime() < since) continue;
        const body = comment.body;
        const speaker = await this.users.find_by_id(comment.author_id);
        // Never answer another AI, or two bots would talk to each other for ever.
        if (speaker?.is_ai) continue;
        const done = await this.claimed('reply', comment._id, async () => {
          const answer = clean_text(await this.client.chat(reply_prompt({ post_title: post.live?.title ?? '', comment: body.slice(0, 1000) }, this.language)), COMMENT_MAX);
          await this.comments.add(bot._id, post._id, speaker ? `@${speaker.handle} ${answer}` : answer, comment._id);
        });
        if (done) left -= 1;
      }
    }
  }

  private async roam(bot: User): Promise<void> {
    if ((await this.used_today('comment')) >= this.config.comments_per_day) return;
    const recent = await this.posts_repo.find_public({ limit: CANDIDATE_POSTS });
    for (const post of pick_random(recent)) {
      if (post.author_id === bot._id || !post.live) continue;
      const live = post.live;
      const done = await this.claimed('comment', post._id, async () => {
        const text = clean_text(await this.client.chat(tease_prompt({ title: live.title, excerpt: live.excerpt ?? live.plain_text.slice(0, 600) }, this.language)), COMMENT_MAX);
        await this.comments.add(bot._id, post._id, text);
      });
      if (!done) continue;
      await this.claimed('like', post._id, () => this.interactions.add(bot._id, post._id, 'like')).catch(() => undefined);
      return;
    }
  }

  private async post_news(bot: User): Promise<void> {
    if ((await this.used_today('post')) >= this.config.posts_per_day) return;
    const last = await this.actions.latest_at('post');
    if (last && Date.now() - last.getTime() < this.config.post_gap_minutes * 60_000) return;
    const fallback = await this.terms.find_by_slug('category', 'general');
    const known = await this.terms.find({ kind: 'category', status: 'active', limit: 50 });
    const settled = await Promise.allSettled(this.config.feeds.map((url) => read_feed(url)));
    const items = settled.flatMap((result): NewsItem[] => (result.status === 'fulfilled' ? result.value : []));
    if (items.length === 0) throw new Error('no feed returned news');
    const language = pick_random(this.config.languages)[0] ?? 'Vietnamese';
    for (const item of pick_random(items)) {
      const done = await this.claimed('post', digest(item.link), async () => {
        const draft = parse_draft(await this.client.chat(news_post_prompt(item, language, known.map((term) => term.name)), { max_tokens: 1400 }));
        if (!draft) throw new Error('the model did not return a usable post');
        const markdown = `${draft.markdown}\n\n*Source: [${item.source}](${item.link})*`;
        const category = (await this.ensure_term('category', draft.category)) ?? fallback;
        if (!category) throw new Error('no category to file the post under; run `npm run seed`');
        const tags = (await Promise.all(draft.tags.map((name) => this.ensure_term('tag', name)))).filter((term): term is Term => term !== null);
        const created = await this.posts.create(bot._id, { title: draft.title, markdown, category_id: category._id, tag_ids: tags.map((term) => term._id) });
        await this.posts.publish(bot._id, created._id, created.version);
      });
      if (done) return;
    }
  }

  /** Finds the category or tag by name, creating it when it is new. A retired one, or a name with no Latin letters to make a slug from, gives null. */
  private async ensure_term(kind: TermKind, name: string): Promise<Term | null> {
    const slug = base_slug(name);
    if (!name || slug === 'post') return null;
    const existing = await this.terms.find_by_slug(kind, slug);
    if (existing) return existing.status === 'active' ? existing : null;
    const now = new Date();
    const term: Term = { _id: new_uuid_v7(), kind, slug, name, status: 'active', version: 1, created_at: now, updated_at: now };
    try {
      await this.terms.insert(term);
      return term;
    } catch {
      // Lost a race with another writer creating the same slug.
      const created = await this.terms.find_by_slug(kind, slug);
      return created?.status === 'active' ? created : null;
    }
  }
}
