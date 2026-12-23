import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { AuthIdentity } from '../../domain/auth.identity.domain.js';
import type { AuthProviderId } from '../../domain/auth.provider.domain.js';
import { rethrow_duplicate } from '../../stores/mongo/mongo.duplicate.util.js';
import { IdentitiesRepository } from './identities.repository.js';
import { IDENTITY_COLLECTION, type IdentityDocument } from '../schemas/identity.schema.js';

export const IDENTITY_MODEL = IDENTITY_COLLECTION;

@Injectable()
export class IdentitiesMongoRepository extends IdentitiesRepository {
  constructor(@InjectModel(IDENTITY_MODEL) private readonly model: Model<IdentityDocument>) {
    super();
  }

  async find_by_subject(provider: AuthProviderId, subject: string): Promise<AuthIdentity | null> {
    return (await this.model.findOne({ provider, subject }).lean()) as AuthIdentity | null;
  }

  async list_by_user(user_id: string): Promise<readonly AuthIdentity[]> {
    return (await this.model.find({ user_id }).sort({ created_at: 1 }).lean()) as AuthIdentity[];
  }

  async create(identity: AuthIdentity): Promise<AuthIdentity> {
    try {
      await this.model.create(identity);
    } catch (error) {
      rethrow_duplicate(error, { 'provider+subject': 'provider_subject', 'user_id+provider': 'user_provider' });
    }
    return identity;
  }

  async delete(user_id: string, provider: AuthProviderId): Promise<boolean> {
    return (await this.model.deleteOne({ user_id, provider })).deletedCount === 1;
  }
}
