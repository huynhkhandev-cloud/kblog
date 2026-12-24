import type { AiConfig } from '../config/ai.config.js';

export interface ChatMessage {
  readonly role: 'system' | 'user' | 'assistant';
  readonly content: string;
}

export interface ChatOptions {
  readonly temperature?: number;
  readonly max_tokens?: number;
}

const TIMEOUT_MS = 60_000;

/** Thin client for any OpenAI-compatible `/chat/completions` endpoint, using the built-in fetch. */
export class AiClient {
  constructor(private readonly config: Pick<AiConfig, 'base_url' | 'api_key' | 'model'>) {}

  async chat(messages: readonly ChatMessage[], options: ChatOptions = {}): Promise<string> {
    const response = await fetch(`${this.config.base_url}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.config.api_key}` },
      body: JSON.stringify({ model: this.config.model, messages, temperature: options.temperature ?? 0.9, max_tokens: options.max_tokens ?? 800 }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // The key and the body of the failed call stay out of the message.
    if (!response.ok) throw new Error(`AI request failed with status ${response.status}`);
    const data = (await response.json()) as { choices?: { message?: { content?: unknown } }[] };
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.trim() === '') throw new Error('AI returned no text');
    return content.trim();
  }
}
