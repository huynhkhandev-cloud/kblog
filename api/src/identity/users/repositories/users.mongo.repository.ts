import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { User } from '../../domain/user.domain.js';
import { rethrow_duplicate } from '../../stores/mongo/mongo.duplicate.util.js';
import { USER_COLLECTION, type UserDocument } from '../schemas/user.schema.js';
import { UsersRepository, type AccessPatch, type AccountFilter, type UserPatch } from './users.repository.js';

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

  async list(filter: AccountFilter): Promise<readonly User[]> {
    const before = filter.before;
    const query: Record<string, unknown> = {
      ...(filter.status && { status: filter.status }), ...(filter.email && { email: filter.email.toLowerCase() }),
      ...(before && { $or: [{ created_at: { $lt: before.t } }, { created_at: before.t, _id: { $lt: before.i } }] }),
    };
    return (await this.model.find(query).sort({ created_at: -1, _id: -1 }).limit(filter.limit + 1).lean()) as User[];
  }

  async change_access(id: string, version: number, patch: AccessPatch): Promise<User | null> {
    return (await this.model.findOneAndUpdate(
      { _id: id, version }, { $set: { ...patch, updated_at: new Date() }, $inc: { version: 1, auth_version: 1 } }, { returnDocument: 'after' },
    ).lean()) as User | null;
  }

  async count_active_admins(): Promise<number> {
    return this.model.countDocuments({ role: 'admin', status: 'active' });
  }

  async find_by_handle(handle: string): Promise<User | null> {
    return (await this.model.findOne({ handle }).lean()) as User | null;
  }

  async adjust_follow_count(id: string, delta: 1 | -1): Promise<boolean> {
    const bound = delta === 1 ? { follow_count: { $lt: 500 } } : { follow_count: { $gt: 0 } };
    return (await this.model.updateOne({ _id: id, ...bound }, { $inc: { follow_count: delta } })).modifiedCount === 1;
  }
}
