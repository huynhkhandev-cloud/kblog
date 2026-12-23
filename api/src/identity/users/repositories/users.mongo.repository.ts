import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { User } from '../../domain/user.domain.js';
import { rethrow_duplicate } from '../../stores/mongo/mongo.duplicate.util.js';
import { USER_COLLECTION, type UserDocument } from '../schemas/user.schema.js';
import { UsersRepository, type UserPatch } from './users.repository.js';

export const USER_MODEL = USER_COLLECTION;

@Injectable()
export class UsersMongoRepository extends UsersRepository {
  constructor(@InjectModel(USER_MODEL) private readonly model: Model<UserDocument>) {
    super();
  }

  async find_by_id(id: string): Promise<User | null> {
    return (await this.model.findById(id).lean()) as User | null;
  }

  async find_by_email(email: string): Promise<User | null> {
    return (await this.model.findOne({ email: email.toLowerCase() }).lean()) as User | null;
  }

  async create(user: User): Promise<User> {
    try {
      await this.model.create(user);
    } catch (error) {
      rethrow_duplicate(error, { email: 'email', handle: 'handle' });
    }
    return user;
  }

  async update(id: string, patch: UserPatch): Promise<User | null> {
    const bump_auth = patch.password_hash === undefined ? {} : { auth_version: 1 };
    return (await this.model.findByIdAndUpdate(
      id, { $set: { ...patch, updated_at: new Date() }, $inc: { version: 1, ...bump_auth } }, { returnDocument: 'after' },
    ).lean()) as User | null;
  }
}
