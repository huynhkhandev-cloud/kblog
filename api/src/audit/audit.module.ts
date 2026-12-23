import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditExportService } from './export/audit.export.service.js';
import { AuditController } from './controllers/audit.controller.js';
import { AuditMongoRepository, AUDIT_MODEL } from './repositories/audit.mongo.repository.js';
import { AuditRepository } from './repositories/audit.repository.js';
import { audit_event_schema } from './schemas/audit.event.schema.js';
import { AuditService } from './services/audit.service.js';

@Module({
  imports: [MongooseModule.forFeature([{ name: AUDIT_MODEL, schema: audit_event_schema }])],
  controllers: [AuditController],
  providers: [{ provide: AuditRepository, useClass: AuditMongoRepository }, AuditService, AuditExportService],
  exports: [AuditService, AuditExportService],
})
export class AuditModule {}
