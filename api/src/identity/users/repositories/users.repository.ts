import type { User } from '../../domain/user.domain.js';

export type UserPatch = Partial<Pick<User, 'password_hash' | 'status' | 'verified_at' | 'display_name' | 'role' | 'author_since' | 'terms_version' | 'is_ai'>>;

export interface AccountFilter {
  readonly status?: User['status'];
  readonly email?: string;
  readonly before?: { readonly t: Date; readonly i: string };
  readonly limit: number;
}

export type AccessPatch = Partial<Pick<User, 'role' | 'status'>>;

/** Persistence port for accounts. Implementations throw `DuplicateKeyError` for `email` and `handle`. */
export abstract class UsersRepository {
  abstract find_by_id(id: string): Promise<User | null>;
  abstract find_by_email(email: string): Promise<User | null>;
  abstract create(user: User): Promise<User>;
  /** Applies the patch, advances `version` and `updated_at`, and returns the new record. */
  abstract update(id: string, patch: UserPatch): Promise<User | null>;
  /** Newest accounts first; returns up to `limit + 1` rows. */
  abstract list(filter: AccountFilter): Promise<readonly User[]>;
  /** Changes role or status at a version and bumps `auth_version`. Null when stale or missing. */
  abstract change_access(id: string, version: number, patch: AccessPatch): Promise<User | null>;
  abstract count_active_admins(): Promise<number>;
  abstract find_by_handle(handle: string): Promise<User | null>;
  /** Moves `follow_count` by one within 0..500; returns false when the bound would be crossed. */
  abstract adjust_follow_count(id: string, delta: 1 | -1): Promise<boolean>;
}
