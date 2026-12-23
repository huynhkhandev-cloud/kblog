import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MongoRateLimitStore, RATE_LIMITS_COLLECTION, rate_limit_schema } from './rate.limit.store.js';

@Module({
  imports: [MongooseModule.forFeature([{ name: RATE_LIMITS_COLLECTION, schema: rate_limit_schema }])],
  providers: [MongoRateLimitStore],
  exports: [MongoRateLimitStore],
})
export class RateLimitStoreModule {}
