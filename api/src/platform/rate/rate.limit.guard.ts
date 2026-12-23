import { Injectable } from '@nestjs/common';
import { ThrottlerGuard, type ThrottlerRequest } from '@nestjs/throttler';
import { createHmac } from 'node:crypto';
import { BUCKETS, bucket_for } from './rate.bucket.js';

interface LimitedRequest {
  readonly method: string;
  readonly path: string;
  readonly ip?: string;
  readonly user?: { readonly _id?: string };
}

/** Applies exactly one named bucket per request, counting by user or IP. Identifiers are stored only as keyed digests. */
@Injectable()
export class RateLimitGuard extends ThrottlerGuard {
  protected override async handleRequest(props: ThrottlerRequest): Promise<boolean> {
    const request = props.context.switchToHttp().getRequest<LimitedRequest>();
    if (props.throttler.name !== bucket_for(request.method, request.path)) return true;
    return super.handleRequest(props);
  }

  protected override async getTracker(req: Record<string, unknown>): Promise<string> {
    const request = req as unknown as LimitedRequest;
    const bucket = BUCKETS.find((candidate) => candidate.name === bucket_for(request.method, request.path));
    const who = bucket?.per === 'user' && request.user?._id ? `u:${request.user._id}` : `ip:${request.ip ?? 'unknown'}`;
    return createHmac('sha256', process.env.RATE_LIMIT_KEY ?? 'kbog-rate').update(who).digest('base64url');
  }
}
