import { Inject, Injectable, Logger } from '@nestjs/common';
import { PostsRepository } from '../../posts/repositories/posts.repository.js';
import { AiClient } from '../client/ai.client.js';
import { AI_CONFIG } from '../config/ai.config.tokens.js';
import type { AiConfig } from '../config/ai.config.js';
import { suggest_prompt, type SuggestCandidate } from './ai.persona.js';
import { parse_suggestions, type Suggestions } from './ai.suggest.util.js';

const CANDIDATES = 30;
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX = 200;
/** A ceiling on model calls whatever the traffic: this route is public and every call costs money. */
const CALLS_PER_MINUTE = 20;

export const NO_SUGGESTIONS: Suggestions = { intro: '', queries: [], picks: [] };

/** What the site's AI would read next, for the search page. Answers are cached per query and language. */
@Injectable()
export class AiSuggestService {
  private readonly logger = new Logger(AiSuggestService.name);
  private readonly client: AiClient;
  private readonly cache = new Map<string, { at: number; value: Promise<Suggestions> }>();
  private calls: number[] = [];

  constructor(@Inject(AI_CONFIG) private readonly config: AiConfig, private readonly posts: PostsRepository) {
    this.client = new AiClient(config);
  }

  suggest(query: string, language: string): Promise<Suggestions> {
    if (!this.config.enabled) return Promise.resolve(NO_SUGGESTIONS);
    const key = `${language}:${query.toLowerCase()}`;
    const now = Date.now();
    const known = this.cache.get(key);
    if (known && now - known.at < CACHE_TTL_MS) return known.value;
    this.calls = this.calls.filter((at) => now - at < 60_000);
    if (this.calls.length >= CALLS_PER_MINUTE) return Promise.resolve(NO_SUGGESTIONS);
    this.calls.push(now);

    const value = this.ask(query, language).catch((error: unknown) => {
      this.logger.warn(`could not suggest: ${error instanceof Error ? error.message : 'unknown error'}`);
      this.cache.delete(key);
      return NO_SUGGESTIONS;
    });
    this.cache.set(key, { at: now, value });
    if (this.cache.size > CACHE_MAX) this.cache.delete(this.cache.keys().next().value as string);
    return value;
  }

  private async ask(query: string, language: string): Promise<Suggestions> {
    const recent = await this.posts.find_public({ limit: CANDIDATES });
    const candidates = recent.flatMap((post): SuggestCandidate[] =>
      post.live && post.slug ? [{ slug: post.slug, title: post.live.title, excerpt: (post.live.excerpt ?? post.live.plain_text).slice(0, 200) }] : [],
    );
    if (candidates.length === 0) return NO_SUGGESTIONS;
    const raw = await this.client.chat(suggest_prompt(query, language, candidates), { temperature: 0.7, max_tokens: 500 });
    return parse_suggestions(raw, candidates);
  }
}
