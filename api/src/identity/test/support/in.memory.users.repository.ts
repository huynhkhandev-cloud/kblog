import { DuplicateKeyError } from '../../domain/duplicate.key.error.js';
import type { User } from '../../domain/user.domain.js';
import { UsersRepository, type AccessPatch, type AccountFilter, type UserPatch } from '../../users/repositories/users.repository.js';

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

  async list(filter: AccountFilter): Promise<readonly User[]> {
    return [...this.rows.values()].filter((u) => (!filter.status || u.status === filter.status) && (!filter.email || u.email === filter.email.toLowerCase()))
      .sort((a, b) => b.created_at.getTime() - a.created_at.getTime()).slice(0, filter.limit + 1);
  }

  async change_access(id: string, version: number, patch: AccessPatch): Promise<User | null> {
    const current = this.rows.get(id);
    if (!current || current.version !== version) return null;
    const next: User = { ...current, ...patch, version: version + 1, auth_version: current.auth_version + 1, updated_at: new Date() };
    this.rows.set(id, next);
    return next;
  }

  async count_active_admins(): Promise<number> {
    return [...this.rows.values()].filter((u) => u.role === 'admin' && u.status === 'active').length;
  }

  async find_by_handle(handle: string): Promise<User | null> {
    return [...this.rows.values()].find((u) => u.handle === handle) ?? null;
  }

  async adjust_follow_count(id: string, delta: 1 | -1): Promise<boolean> {
    const current = this.rows.get(id);
    if (!current) return false;
    const next = current.follow_count + delta;
    if (next < 0 || next > 500) return false;
    this.rows.set(id, { ...current, follow_count: next });
    return true;
  }
}
