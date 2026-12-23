import { Injectable, NotFoundException } from '@nestjs/common';
import { auth_conflict } from '../../domain/auth.exception.js';
import type { AuthProviderId } from '../../domain/auth.provider.domain.js';
import { MailOutboxService } from '../../mail/services/mail.outbox.service.js';
import { UsersService } from '../../users/services/users.service.js';
import { IdentitiesRepository } from '../repositories/identities.repository.js';

export interface LinkedProviderView {
  readonly provider: AuthProviderId;
  readonly email?: string;
  readonly display_name?: string;
  readonly created_at: Date;
}

export interface LoginMethodsView {
  readonly has_password: boolean;
  readonly providers: readonly LinkedProviderView[];
}

const LABELS: Readonly<Record<AuthProviderId, string>> = { google: 'Google', facebook: 'Facebook', kauth: 'KAuth' };

@Injectable()
export class IdentitiesService {
  constructor(
    private readonly users: UsersService,
    private readonly identities: IdentitiesRepository,
    private readonly mail: MailOutboxService,
  ) {}

  async list(user_id: string): Promise<LoginMethodsView> {
    const user = await this.users.find_by_id(user_id);
    if (!user) throw new NotFoundException({ code: 'account_not_found', message: 'Account not found.' });
    const rows = await this.identities.list_by_user(user_id);
    return {
      has_password: user.password_hash !== undefined,
      providers: rows.map(({ provider, email, display_name, created_at }) => ({
        provider, created_at, ...(email && { email }), ...(display_name && { display_name }),
      })),
    };
  }

  /** Removes one sign-in method. The last one cannot go: the account would be unreachable. */
  async unlink(user_id: string, provider: AuthProviderId): Promise<void> {
    const user = await this.users.find_by_id(user_id);
    if (!user) throw new NotFoundException({ code: 'account_not_found', message: 'Account not found.' });
    const rows = await this.identities.list_by_user(user_id);
    if (!rows.some((row) => row.provider === provider)) {
      throw new NotFoundException({ code: 'provider_not_linked', message: `${LABELS[provider]} is not linked.` });
    }
    if (user.password_hash === undefined && rows.length <= 1) {
      throw auth_conflict('last_login_method', 'Set a password or link another provider before removing your only way to sign in.');
    }
    await this.identities.delete(user_id, provider);
    await this.mail.notify(user.email, `${LABELS[provider]} sign-in removed`,
      `${LABELS[provider]} can no longer be used to sign in to your account. If this was not you, reset your password now.`);
  }
}
