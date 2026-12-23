import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { new_uuid_v7 } from '../id/uuid.v7.util.js';
import { type ApiError, type ApiErrorField, DEFAULT_ERROR_CODES } from './api.error.domain.js';

const MAX_FIELDS = 30;

function pick_string(value: unknown, fallback: string, max: number): string {
  return typeof value === 'string' && value.length > 0 ? value.slice(0, max) : fallback;
}

function read_fields(value: unknown): readonly ApiErrorField[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const fields = value.flatMap((item: unknown) => {
    const row = item as { path?: unknown; issue?: unknown };
    return typeof row?.path === 'string' && typeof row?.issue === 'string'
      ? [{ path: row.path.slice(0, 120), issue: row.issue.slice(0, 160) }] : [];
  });
  return fields.length > 0 ? fields.slice(0, MAX_FIELDS) : undefined;
}

/** Every failure leaves as the documented `{code, message, request_id, fields?}` body with `no-store`. */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('Http');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const request = http.getRequest<Request>();
    const request_id = (request as Request & { request_id?: string }).request_id ?? new_uuid_v7();
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const body = this.body(exception, status, request_id);
    if (status >= 500) this.logger.error(`${request.method} ${request.path} -> ${status} (${request_id})`, exception instanceof Error ? exception.stack : undefined);
    if (response.headersSent) return;
    response.status(status).setHeader('Cache-Control', 'no-store').json(body);
  }

  private body(exception: unknown, status: number, request_id: string): ApiError {
    const fallback = DEFAULT_ERROR_CODES[status] ?? 'error';
    if (!(exception instanceof HttpException) || status >= 500) {
      return { code: fallback, message: status >= 500 ? 'Something went wrong. Try again later.' : 'Request failed.', request_id };
    }
    const payload = exception.getResponse();
    const record = typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>) : {};
    const text = typeof payload === 'string' ? payload : record.message;
    const fields = read_fields(record.fields);
    return {
      code: pick_string(record.code, fallback, 64),
      message: pick_string(Array.isArray(text) ? text.join('; ') : text, exception.message || 'Request failed.', 500),
      request_id, ...(fields && { fields }),
    };
  }
}
