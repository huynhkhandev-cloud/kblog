import { Injectable, type NestMiddleware, createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { new_uuid_v7 } from '../id/uuid.v7.util.js';

const SAFE_ID = /^[A-Za-z0-9._-]{1,64}$/;

export type RequestWithId = Request & { request_id?: string };

/** Gives every request an id, honouring a sane inbound `X-Request-Id`, and echoes it back. */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(request: RequestWithId, response: Response, next: NextFunction): void {
    const inbound = request.headers['x-request-id'];
    request.request_id = typeof inbound === 'string' && SAFE_ID.test(inbound) ? inbound : new_uuid_v7();
    response.setHeader('X-Request-Id', request.request_id);
    next();
  }
}

export const RequestId = createParamDecorator((_data: unknown, context: ExecutionContext): string =>
  context.switchToHttp().getRequest<RequestWithId>().request_id ?? 'unknown');
