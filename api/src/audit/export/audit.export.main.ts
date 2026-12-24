import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { appendFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { mongo_uri, mongoose_options } from '../../platform/database/database.options.js';
import { AuditMongoRepository, AUDIT_MODEL } from '../repositories/audit.mongo.repository.js';
import { AuditRepository } from '../repositories/audit.repository.js';
import { audit_event_schema } from '../schemas/audit.event.schema.js';
import { AuditExportService, type ExportCheckpoint } from './audit.export.service.js';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), MongooseModule.forRoot(mongo_uri(), mongoose_options()), MongooseModule.forFeature([{ name: AUDIT_MODEL, schema: audit_event_schema }])],
  providers: [{ provide: AuditRepository, useClass: AuditMongoRepository }, AuditExportService],
})
class AuditExportModule {}

/** Separate process, own identity: appends audit history to JSON lines files under AUDIT_EXPORT_DIR. */
const logger = new Logger('AuditExport');
const directory = process.env.AUDIT_EXPORT_DIR;
if (!directory) {
  logger.error('AUDIT_EXPORT_DIR is not set');
  process.exit(1);
}
await mkdir(directory, { recursive: true });
const checkpoint_path = join(directory, 'checkpoint.json');
const read_checkpoint = async (): Promise<ExportCheckpoint> => {
  try { return JSON.parse(await readFile(checkpoint_path, 'utf8')) as ExportCheckpoint; } catch { return { recent: {} }; }
};

const app = await NestFactory.createApplicationContext(AuditExportModule);
const file = join(directory, `audit-${new Date().toISOString().slice(0, 10)}.jsonl`);
const result = await app.get(AuditExportService).run(await read_checkpoint(), {
  write: (lines) => appendFile(file, `${lines.join('\n')}\n`, { mode: 0o600 }),
});
// Write the checkpoint last and atomically: a crash in between repeats events, which the next run deduplicates by id.
await writeFile(`${checkpoint_path}.tmp`, JSON.stringify(result.checkpoint), { mode: 0o600 });
await rename(`${checkpoint_path}.tmp`, checkpoint_path);
logger.log(`exported ${result.exported} audit events`);
await app.close();
