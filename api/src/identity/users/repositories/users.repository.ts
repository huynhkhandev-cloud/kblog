import type { User } from '../../domain/user.domain.js';

export type UserPatch = Partial<Pick<User, 'password_hash' | 'status' | 'verified_at' | 'display_name' | 'role' | 'author_since' | 'terms_version'>>;

/** Persistence port for accounts. Implementations throw `DuplicateKeyError` for `email` and `handle`. */
export abstract class UsersRepository {
  abstract find_by_id(id: string): Promise<User | null>;
  abstract find_by_email(email: string): Promise<User | null>;
  abstract create(user: User): Promise<User>;
  /** Applies the patch, advances `version` and `updated_at`, and returns the new record. */
  abstract update(id: string, patch: UserPatch): Promise<User | null>;
}
