import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { SettingsController } from './controllers/settings.controller.js';
import { SettingsMongoRepository, SETTINGS_MODEL } from './repositories/settings.mongo.repository.js';
import { SettingsRepository } from './repositories/settings.repository.js';
import { settings_schema } from './schemas/settings.schema.js';
import { SettingsService } from './services/settings.service.js';

@Module({
  imports: [AuditModule, MongooseModule.forFeature([{ name: SETTINGS_MODEL, schema: settings_schema }])],
  controllers: [SettingsController],
  providers: [{ provide: SettingsRepository, useClass: SettingsMongoRepository }, SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
