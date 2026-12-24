import { Injectable, Optional } from '@nestjs/common';
import { ActivityService } from '../../../insights/services/activity.service.js';
import { new_uuid_v7 } from '../../../platform/id/uuid.v7.util.js';
import { DuplicateKeyError } from '../../domain/duplicate.key.error.js';
import type { User } from '../../domain/user.domain.js';
import { UsersRepository } from '../repositories/users.repository.js';

const MAX_HANDLE_ATTEMPTS = 6;
const HANDLE_MAX = 30;
const HANDLE_MIN = 3;

export interface ProviderSignup {
  readonly email: string;
  readonly display_name: string;
}

export function derive_handle_base(email: string): string {
  const local = email.split('@')[0] ?? '';
  const cleaned = local.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const padded = cleaned.length >= HANDLE_MIN ? cleaned : `${cleaned}user`.slice(0, HANDLE_MAX);
  return padded.slice(0, HANDLE_MAX);
}

function derive_display_name(input: ProviderSignup): string {
  const name = input.display_name.trim().slice(0, 80);
  return name || (input.email.split('@')[0] ?? 'member').slice(0, 80);
}

@Injectable()
export class UsersService {
  constructor(private readonly users: UsersRepository, @Optional() private readonly activity?: ActivityService) {}

  find_by_id(id: string): Promise<User | null> {
    return this.users.find_by_id(id);
  }

  find_by_email(email: string): Promise<User | null> {
    return this.users.find_by_email(email.trim().toLowerCase());
  }

  /** Creates an active, email-verified reader that has no password until the owner sets one. */
  create_provider_user(input: ProviderSignup): Promise<User> {
    return this.create_reader(input, { status: 'active', verified_at: new Date() });
  }

  /** The site's automated writer: an active author flagged `is_ai`, with no password and so no way to sign in. */
  async ensure_ai_writer(input: ProviderSignup): Promise<User> {
    const existing = await this.find_by_email(input.email);
    const user = existing ?? (await this.create_provider_user(input));
    if (user.role === 'author' && user.is_ai && user.status === 'active') return user;
    return (await this.users.update(user._id, { role: 'author', author_since: user.author_since ?? new Date(), is_ai: true, status: 'active' })) ?? user;
  }

  /** Creates a pending reader with a password whose address must still be verified. */
  create_pending_user(input: ProviderSignup & { password_hash: string; handle?: string }): Promise<User> {
    return this.create_reader(input, { status: 'pending', password_hash: input.password_hash }, input.handle);
  }

  /** Reader to author, once. Returns false when the account cannot enroll. */
  async enroll_author(id: string, terms_version: string): Promise<boolean> {
    const user = await this.users.find_by_id(id);
    if (!user || user.role !== 'reader' || user.status !== 'active' || user.author_since) return false;
    await this.users.update(id, { role: 'author', author_since: new Date(), terms_version });
    return true;
  }

  private async create_reader(
    input: ProviderSignup,
    extra: Pick<User, 'status'> & Partial<Pick<User, 'verified_at' | 'password_hash'>>,
    chosen_handle?: string,
  ): Promise<User> {
    const email = input.email.trim().toLowerCase();
    const now = new Date();
    const base = derive_handle_base(email);
    for (let attempt = 0; attempt < (chosen_handle ? 1 : MAX_HANDLE_ATTEMPTS); attempt += 1) {
      if (chosen_handle) {
        return this.counted(await this.users.create({
          _id: new_uuid_v7(), email, handle: chosen_handle, display_name: derive_display_name(input), role: 'reader',
          follow_count: 0, auth_version: 1, version: 1, created_at: now, updated_at: now, ...extra,
        }));
      }
      const suffix = attempt === 0 ? '' : `_${new_uuid_v7().slice(-4)}`;
      const handle = `${base.slice(0, HANDLE_MAX - suffix.length)}${suffix}`;
      try {
        return this.counted(await this.users.create({
          _id: new_uuid_v7(), email, handle, display_name: derive_display_name(input), role: 'reader',
          follow_count: 0, auth_version: 1, version: 1, created_at: now, updated_at: now, ...extra,
        }));
      } catch (error) {
        if (!(error instanceof DuplicateKeyError) || error.key !== 'handle') throw error;
      }
    }
    throw new DuplicateKeyError('handle');
  }

  private async counted(user: User): Promise<User> {
    await this.activity?.record('signup', user._id, user._id);
    return user;
  }

  find_by_handle(handle: string): Promise<User | null> {
    return this.users.find_by_handle(handle);
  }

  adjust_follow_count(id: string, delta: 1 | -1): Promise<boolean> {
    return this.users.adjust_follow_count(id, delta);
  }

  set_password_hash(id: string, password_hash: string): Promise<User | null> {
    return this.users.update(id, { password_hash });
  }

  /** Marks the address verified and activates a pending account. Returns false if the address is no longer the account's. */
  async mark_verified(id: string, email: string): Promise<boolean> {
    const user = await this.users.find_by_id(id);
    if (!user || user.email !== email.trim().toLowerCase() || user.status === 'suspended') return false;
    if (user.verified_at && user.status === 'active') return true;
    await this.users.update(id, { verified_at: user.verified_at ?? new Date(), status: 'active' });
    return true;
  }
}
