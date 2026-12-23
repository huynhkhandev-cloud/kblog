import type { AuthProviderId } from './auth.provider.domain.js';

/** One external account linked to a user. `(provider, subject)` and `(user_id, provider)` are unique. */
export interface AuthIdentity {
  readonly _id: string;
  readonly user_id: string;
  readonly provider: AuthProviderId;
  readonly subject: string;
  readonly email?: string;
  readonly display_name?: string;
  readonly created_at: Date;
}
