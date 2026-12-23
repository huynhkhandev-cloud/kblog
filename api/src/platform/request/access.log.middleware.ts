import { Injectable, Logger, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import type { RequestWithId } from './request.id.middleware.js';

/** Path only: query strings can hold search text, tokens and signed upload signatures. */
export const redacted_path = (original_url: string): string => original_url.split('?')[0] ?? '';

/** One line per request with no query string, body, credentials, email or client address. */
@Injectable()
export class AccessLogMiddleware implements NestMiddleware {
  private readonly logger = new Logger('http');

  use(request: RequestWithId, response: Response, next: NextFunction): void {
    const started = process.hrtime.bigint();
    response.on('finish', () => {
      const elapsed_ms = Number((process.hrtime.bigint() - started) / 1_000_000n);
      this.logger.log(`${request.method} ${redacted_path(request.originalUrl)} ${response.statusCode} ${elapsed_ms}ms rid=${request.request_id ?? 'unknown'}`);
    });
    next();
  }
}
