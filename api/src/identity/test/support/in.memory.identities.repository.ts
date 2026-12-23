import { DuplicateKeyError } from '../../domain/duplicate.key.error.js';
import type { AuthIdentity } from '../../domain/auth.identity.domain.js';
import type { AuthProviderId } from '../../domain/auth.provider.domain.js';
import { IdentitiesRepository } from '../../identities/repositories/identities.repository.js';

export class InMemoryIdentitiesRepository extends IdentitiesRepository {
  private rows: readonly AuthIdentity[] = [];

  async find_by_subject(provider: AuthProviderId, subject: string): Promise<AuthIdentity | null> {
    return this.rows.find((row) => row.provider === provider && row.subject === subject) ?? null;
  }

  async list_by_user(user_id: string): Promise<readonly AuthIdentity[]> {
    return this.rows.filter((row) => row.user_id === user_id);
  }

  async create(identity: AuthIdentity): Promise<AuthIdentity> {
    if (this.rows.some((row) => row.provider === identity.provider && row.subject === identity.subject)) {
      throw new DuplicateKeyError('provider_subject');
    }
    if (this.rows.some((row) => row.user_id === identity.user_id && row.provider === identity.provider)) {
      throw new DuplicateKeyError('user_provider');
    }
    this.rows = [...this.rows, identity];
    return identity;
  }

  async delete(user_id: string, provider: AuthProviderId): Promise<boolean> {
    const kept = this.rows.filter((row) => !(row.user_id === user_id && row.provider === provider));
    const removed = kept.length !== this.rows.length;
    this.rows = kept;
    return removed;
  }
}
