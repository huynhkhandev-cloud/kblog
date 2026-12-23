import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { BUCKETS } from './rate.bucket.js';
import { RateLimitGuard } from './rate.limit.guard.js';
import { RateLimitStoreModule } from './rate.limit.store.module.js';
import { MongoRateLimitStore } from './rate.limit.store.js';

/**
 * Import after the authentication module so `request.user` is known, and before authorization.
 * Counters live in MongoDB with a TTL index, so every replica enforces the same budget.
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      imports: [RateLimitStoreModule],
      inject: [MongoRateLimitStore],
      useFactory: (storage: MongoRateLimitStore) => ({ throttlers: BUCKETS.map(({ name, limit, ttl }) => ({ name, limit, ttl })), storage }),
    }),
  ],
  providers: [{ provide: APP_GUARD, useClass: RateLimitGuard }],
})
export class RateLimitModule {}
