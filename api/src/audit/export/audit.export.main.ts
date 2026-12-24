import { Logger, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { getDiskToken, StorageModule, type StorageDisk } from '@nestjs/storage';
import { mongo_uri, mongoose_options } from '../../platform/database/database.options.js';
import { AuditMongoRepository, AUDIT_MODEL } from '../repositories/audit.mongo.repository.js';
import { AuditRepository } from '../repositories/audit.repository.js';
import { audit_event_schema } from '../schemas/audit.event.schema.js';
import { AuditExportService, type ExportCheckpoint } from './audit.export.service.js';
import { create_export_options, EXPORT_DISK } from './audit.export.storage.js';

const CHECKPOINT_KEY = 'checkpoint.json';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRoot(mongo_uri(), mongoose_options()),
    MongooseModule.forFeature([{ name: AUDIT_MODEL, schema: audit_event_schema }]),
    StorageModule.forRoot(create_export_options()),
  ],
  providers: [{ provide: AuditRepository, useClass: AuditMongoRepository }, AuditExportService],
})
class AuditExportModule {}

async function read_checkpoint(disk: StorageDisk): Promise<ExportCheckpoint> {
  try {
    return JSON.parse((await disk.getBuffer(CHECKPOINT_KEY)).toString('utf8')) as ExportCheckpoint;
  } catch {
    return { recent: {} };
  }
}

/** Separate process, own identity: writes one JSON lines object per run, then the checkpoint. */
const logger = new Logger('AuditExport');
const app = await NestFactory.createApplicationContext(AuditExportModule);
const disk = app.get<StorageDisk>(getDiskToken(EXPORT_DISK), { strict: false });
const lines: string[] = [];
const result = await app.get(AuditExportService).run(await read_checkpoint(disk), {
  write: async (batch) => { lines.push(...batch); },
});
if (lines.length > 0) {
  await disk.put(`audit-${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`, `${lines.join('\n')}\n`, { contentType: 'application/x-ndjson' });
}
// The checkpoint is written last: a crash in between repeats events, which the next run deduplicates by id.
await disk.put(CHECKPOINT_KEY, JSON.stringify(result.checkpoint), { contentType: 'application/json' });
logger.log(`exported ${result.exported} audit events`);
await app.close();
