import type { AuthIdentity } from '../../domain/auth.identity.domain.js';
import type { AuthProviderId } from '../../domain/auth.provider.domain.js';

/**
 * Persistence port for linked provider accounts. `create` throws `DuplicateKeyError`
 * for `provider_subject` (account owned elsewhere) and `user_provider` (user already linked).
 */
export abstract class IdentitiesRepository {
  abstract find_by_subject(provider: AuthProviderId, subject: string): Promise<AuthIdentity | null>;
  abstract list_by_user(user_id: string): Promise<readonly AuthIdentity[]>;
  abstract create(identity: AuthIdentity): Promise<AuthIdentity>;
  abstract delete(user_id: string, provider: AuthProviderId): Promise<boolean>;
}
