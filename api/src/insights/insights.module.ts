import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AnalyticsController } from './controllers/analytics.controller.js';
import { activity_schema } from './schemas/activity.schema.js';
import { ACTIVITY_MODEL, ActivityService } from './services/activity.service.js';

/** Global so any feature can record an event without importing this module. */
@Global()
@Module({
  imports: [MongooseModule.forFeature([{ name: ACTIVITY_MODEL, schema: activity_schema }])],
  controllers: [AnalyticsController],
  providers: [ActivityService],
  exports: [ActivityService],
})
export class InsightsModule {}
