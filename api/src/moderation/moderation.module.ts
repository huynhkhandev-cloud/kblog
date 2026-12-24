import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { CommunityModule } from '../community/community.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { PostsModule } from '../posts/posts.module.js';
import { ModerationController } from './controllers/moderation.controller.js';
import { ReportsMongoRepository, REPORTS_MODEL } from './repositories/reports.mongo.repository.js';
import { ReportsRepository } from './repositories/reports.repository.js';
import { report_schema } from './schemas/report.schema.js';
import { ModerationService } from './services/moderation.service.js';

@Module({
  imports: [AuditModule, CommunityModule, IdentityModule, PostsModule, MongooseModule.forFeature([{ name: REPORTS_MODEL, schema: report_schema }])],
  controllers: [ModerationController],
  providers: [{ provide: ReportsRepository, useClass: ReportsMongoRepository }, ModerationService],
  exports: [ModerationService],
})
export class ModerationModule {}
