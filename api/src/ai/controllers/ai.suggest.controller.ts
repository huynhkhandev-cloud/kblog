import { Controller, Get, Query } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { AiSuggestService } from '../services/ai.suggest.service.js';
import type { Suggestions } from '../services/ai.suggest.util.js';

const LANGUAGES: Readonly<Record<string, string>> = { en: 'English', vi: 'Vietnamese' };
const QUERY_MAX = 80;

@Controller('public/ai')
export class AiSuggestController {
  constructor(private readonly suggestions: AiSuggestService) {}

  @Public()
  @Get('suggestions')
  suggest(@Query('q') q?: unknown, @Query('lang') lang?: unknown): Promise<Suggestions> {
    const query = typeof q === 'string' ? q.trim().replace(/\s+/g, ' ').slice(0, QUERY_MAX) : '';
    return this.suggestions.suggest(query, LANGUAGES[String(lang)] ?? 'Vietnamese');
  }
}
