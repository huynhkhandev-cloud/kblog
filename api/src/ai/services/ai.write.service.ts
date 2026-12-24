import { HttpException, Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { AiClient } from '../client/ai.client.js';
import { AI_CONFIG } from '../config/ai.config.tokens.js';
import type { AiConfig } from '../config/ai.config.js';
import type { WriteRequest } from '../dto/ai.write.dto.js';
import { writing_prompt } from './ai.persona.js';
import { parse_draft } from './ai.text.util.js';

const LANGUAGES = { en: 'English', vi: 'Vietnamese' } as const;
const WINDOW_MS = 10 * 60 * 1000;
/** Every call costs money, so each writer gets a fixed budget per window. */
const CALLS_PER_WINDOW = 15;

export interface Written {
  readonly title: string;
  readonly markdown: string;
}

@Injectable()
export class AiWriteService {
  private readonly logger = new Logger(AiWriteService.name);
  private readonly client: AiClient;
  private readonly calls = new Map<string, number[]>();

  constructor(@Inject(AI_CONFIG) private readonly config: AiConfig) {
    this.client = new AiClient(config);
  }

  async write(writer_id: string, request: WriteRequest): Promise<Written> {
    if (!this.config.enabled) throw new ServiceUnavailableException({ code: 'ai_off', message: 'The AI assistant is turned off.' });
    this.spend(writer_id);
    try {
      const raw = await this.client.chat(writing_prompt(request, LANGUAGES[request.lang]), { temperature: 0.7, max_tokens: 1800 });
      const draft = parse_draft(raw);
      if (draft) return { title: draft.title, markdown: draft.markdown };
      this.logger.warn('the model answered without a usable draft');
    } catch (error) {
      this.logger.warn(error instanceof Error ? error.message : 'unknown error');
    }
    throw new ServiceUnavailableException({ code: 'ai_failed', message: 'The AI could not write this time. Try again.' });
  }

  private spend(writer_id: string): void {
    const now = Date.now();
    const recent = (this.calls.get(writer_id) ?? []).filter((at) => now - at < WINDOW_MS);
    if (recent.length >= CALLS_PER_WINDOW) throw new HttpException({ code: 'rate_limited', message: 'Too many requests. Wait a few minutes.' }, 429);
    this.calls.set(writer_id, [...recent, now]);
  }
}
