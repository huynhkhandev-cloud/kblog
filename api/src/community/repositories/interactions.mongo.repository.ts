import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { Interaction, InteractionKind } from '../domain/interaction.domain.js';
import { INTERACTIONS_COLLECTION } from '../schemas/interaction.schema.js';
import { InteractionsRepository } from './interactions.repository.js';

export const INTERACTIONS_MODEL = INTERACTIONS_COLLECTION;

@Injectable()
export class InteractionsMongoRepository extends InteractionsRepository {
  constructor(@InjectModel(INTERACTIONS_MODEL) private readonly model: Model<Interaction>) {
    super();
  }

  async add(interaction: Interaction): Promise<boolean> {
    const result = await this.model.updateOne(
      { user_id: interaction.user_id, post_id: interaction.post_id, kind: interaction.kind }, { $setOnInsert: interaction }, { upsert: true },
    );
    return result.upsertedCount === 1;
  }

  async remove(user_id: string, post_id: string, kind: InteractionKind): Promise<boolean> {
    return (await this.model.deleteOne({ user_id, post_id, kind })).deletedCount === 1;
  }

  async has(user_id: string, post_id: string, kind: InteractionKind): Promise<boolean> {
    return (await this.model.exists({ user_id, post_id, kind })) !== null;
  }
}
