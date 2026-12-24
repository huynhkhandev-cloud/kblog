import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { new_uuid_v7 } from '../../platform/id/uuid.v7.util.js';
import type { AiAction, AiActionKind } from '../domain/ai.action.domain.js';
import { AI_ACTIONS_COLLECTION } from '../schemas/ai.action.schema.js';
import { AiActionsRepository } from './ai.actions.repository.js';

export const AI_ACTIONS_MODEL = AI_ACTIONS_COLLECTION;

@Injectable()
export class AiActionsMongoRepository extends AiActionsRepository {
  constructor(@InjectModel(AI_ACTIONS_MODEL) private readonly model: Model<AiAction>) {
    super();
  }

  async claim(kind: AiActionKind, key: string, at: Date): Promise<boolean> {
    const result = await this.model.updateOne({ kind, key }, { $setOnInsert: { _id: new_uuid_v7(), kind, key, at } }, { upsert: true });
    return result.upsertedCount === 1;
  }

  async release(kind: AiActionKind, key: string): Promise<void> {
    await this.model.deleteOne({ kind, key });
  }

  count_since(kind: AiActionKind, since: Date): Promise<number> {
    return this.model.countDocuments({ kind, at: { $gte: since } });
  }

  async latest_at(kind: AiActionKind): Promise<Date | null> {
    const latest = await this.model.findOne({ kind }).sort({ at: -1 }).lean();
    return latest?.at ?? null;
  }
}
