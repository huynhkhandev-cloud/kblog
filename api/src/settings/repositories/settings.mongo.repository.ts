import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { SETTINGS_ID, type Settings, type SettingsPatch } from '../domain/settings.domain.js';
import { SETTINGS_COLLECTION } from '../schemas/settings.schema.js';
import { SettingsRepository } from './settings.repository.js';

export const SETTINGS_MODEL = SETTINGS_COLLECTION;

@Injectable()
export class SettingsMongoRepository extends SettingsRepository {
  constructor(@InjectModel(SETTINGS_MODEL) private readonly model: Model<Settings>) {
    super();
  }

  async find(): Promise<Settings | null> {
    return (await this.model.findById(SETTINGS_ID).lean()) as Settings | null;
  }

  async insert_if_absent(settings: Settings): Promise<void> {
    await this.model.updateOne({ _id: SETTINGS_ID }, { $setOnInsert: settings }, { upsert: true });
  }

  async update(patch: SettingsPatch, version: number): Promise<Settings | null> {
    return (await this.model.findOneAndUpdate(
      { _id: SETTINGS_ID, version }, { $set: { ...patch, updated_at: new Date() }, $inc: { version: 1 } }, { returnDocument: 'after' },
    ).lean()) as Settings | null;
  }
}
