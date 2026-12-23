import type { Settings, SettingsPatch } from '../domain/settings.domain.js';

export abstract class SettingsRepository {
  abstract find(): Promise<Settings | null>;
  /** Inserts the singleton only if it is absent, so seeding never overwrites an edit. */
  abstract insert_if_absent(settings: Settings): Promise<void>;
  /** Applies the patch only if `version` still matches; returns the new record, or null on a stale version. */
  abstract update(patch: SettingsPatch, version: number): Promise<Settings | null>;
}
