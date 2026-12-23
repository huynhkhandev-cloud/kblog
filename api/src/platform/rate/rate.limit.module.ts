import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { BUCKETS } from './rate.bucket.js';
import { RateLimitGuard } from './rate.limit.guard.js';

/**
 * Import after the authentication module so `request.user` is known, and before authorization.
 * Storage is in memory: with more than one API replica, supply a shared store so limits hold across them.
 */
@Module({
  imports: [ThrottlerModule.forRoot({ throttlers: BUCKETS.map(({ name, limit, ttl }) => ({ name, limit, ttl })) })],
  providers: [{ provide: APP_GUARD, useClass: RateLimitGuard }],
})
export class RateLimitModule {}
