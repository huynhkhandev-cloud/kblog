import { ConflictException, Injectable, type OnModuleInit } from '@nestjs/common';
import { AuditService } from '../../audit/services/audit.service.js';
import { DEFAULT_SETTINGS, SETTINGS_ID, type Settings, type SettingsPatch } from '../domain/settings.domain.js';
import { SettingsRepository } from '../repositories/settings.repository.js';

export interface SettingsChange extends SettingsPatch {
  readonly version: number;
  readonly reason: string;
}

@Injectable()
export class SettingsService implements OnModuleInit {
  constructor(private readonly settings: SettingsRepository, private readonly audit: AuditService) {}

  async onModuleInit(): Promise<void> {
    await this.settings.insert_if_absent({ ...DEFAULT_SETTINGS, updated_at: new Date() });
  }

  async get(): Promise<Settings> {
    const current = await this.settings.find();
    if (current) return current;
    await this.onModuleInit();
    return (await this.settings.find())!;
  }

  /** Changes only the supplied fields. A stale `version` is a 409 and nothing is written. */
  async update(change: SettingsChange, actor_id: string, request_id: string): Promise<Settings> {
    const { version, reason, ...patch } = change;
    const next = await this.settings.update(patch, version);
    if (!next) throw new ConflictException({ code: 'version_conflict', message: 'The settings changed since you loaded them.' });
    await this.audit.record({ actor_id, action: 'update_settings', target_type: 'settings', target_id: SETTINGS_ID, reason, request_id });
    return next;
  }
}
