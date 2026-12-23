import { DuplicateKeyError } from '../../domain/duplicate.key.error.js';
import type { User } from '../../domain/user.domain.js';
import { UsersRepository, type UserPatch } from '../../users/repositories/users.repository.js';

export class InMemoryUsersRepository extends UsersRepository {
  private readonly rows = new Map<string, User>();

  async find_by_id(id: string): Promise<User | null> {
    return this.rows.get(id) ?? null;
  }

  async find_by_email(email: string): Promise<User | null> {
    return [...this.rows.values()].find((user) => user.email === email.toLowerCase()) ?? null;
  }

  async create(user: User): Promise<User> {
    const rows = [...this.rows.values()];
    if (rows.some((row) => row.email === user.email)) throw new DuplicateKeyError('email');
    if (rows.some((row) => row.handle === user.handle)) throw new DuplicateKeyError('handle');
    this.rows.set(user._id, user);
    return user;
  }

  async update(id: string, patch: UserPatch): Promise<User | null> {
    const current = this.rows.get(id);
    if (!current) return null;
    const next: User = {
      ...current, ...patch, version: current.version + 1, updated_at: new Date(),
      auth_version: patch.password_hash === undefined ? current.auth_version : current.auth_version + 1,
    };
    this.rows.set(id, next);
    return next;
  }
}
