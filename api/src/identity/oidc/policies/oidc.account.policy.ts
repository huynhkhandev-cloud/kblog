import { Inject, Injectable } from '@nestjs/common';
import type { OidcProfile, OidcResolveContext } from '@nestjs/authentication';
import { new_uuid_v7 } from '../../../platform/id/uuid.v7.util.js';
import { AUTH_CONFIG } from '../../auth/config/auth.config.token.js';
import type { AuthConfig } from '../../auth/config/auth.config.js';
import { auth_conflict, auth_forbidden, auth_unauthorized } from '../../domain/auth.exception.js';
import { is_auth_provider_id, type AuthProviderId } from '../../domain/auth.provider.domain.js';
import { DuplicateKeyError } from '../../domain/duplicate.key.error.js';
import { IdentitiesRepository } from '../../identities/repositories/identities.repository.js';
import { MailOutboxService } from '../../mail/services/mail.outbox.service.js';
import { SettingsService } from '../../../settings/services/settings.service.js';
import { UsersService } from '../../users/services/users.service.js';

export interface ResolvedUser {
  readonly id: string;
}

const PROVIDER_LABELS: Readonly<Record<AuthProviderId, string>> = { google: 'Google', facebook: 'Facebook', kauth: 'KAuth' };

/**
 * Decides which account a provider sign-in belongs to. A provider is never merged into an
 * existing local account by email: the owner signs in first, then links from a live session.
 */
@Injectable()
export class OidcAccountPolicy {
  constructor(
    private readonly users: UsersService,
    private readonly identities: IdentitiesRepository,
    private readonly mail: MailOutboxService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    private readonly settings: SettingsService,
  ) {}

  async resolve(profile: OidcProfile, context: OidcResolveContext): Promise<ResolvedUser | null> {
    if (!is_auth_provider_id(profile.provider) || !profile.subject) return null;
    const existing = await this.identities.find_by_subject(profile.provider, profile.subject);
    return context.linkTo
      ? this.link(profile.provider, profile, context.linkTo.id, existing?.user_id)
      : this.sign_in(profile.provider, profile, existing?.user_id);
  }

  private async link(provider: AuthProviderId, profile: OidcProfile, user_id: string, owner_id?: string): Promise<ResolvedUser | null> {
    const user = await this.users.find_by_id(user_id);
    if (!user || user.status !== 'active') return null;
    if (owner_id) {
      if (owner_id === user._id) return { id: user._id };
      throw auth_conflict('identity_already_linked', 'This account is already linked to another user.');
    }
    try {
      await this.identities.create({
        _id: new_uuid_v7(), user_id: user._id, provider, subject: profile.subject,
        ...(profile.email && { email: profile.email }), ...(profile.name && { display_name: profile.name }), created_at: new Date(),
      });
    } catch (error) {
      if (!(error instanceof DuplicateKeyError)) throw error;
      throw error.key === 'user_provider'
        ? auth_conflict('provider_already_linked', `Another ${PROVIDER_LABELS[provider]} account is already linked.`)
        : auth_conflict('identity_already_linked', 'This account is already linked to another user.');
    }
    await this.mail.notify(user.email, `${PROVIDER_LABELS[provider]} sign-in linked`,
      `${PROVIDER_LABELS[provider]} can now be used to sign in to your account. If this was not you, reset your password and unlink it.`);
    return { id: user._id };
  }

  private async sign_in(provider: AuthProviderId, profile: OidcProfile, owner_id?: string): Promise<ResolvedUser> {
    if (owner_id) return this.known_user(owner_id);
    if (!profile.email || !profile.emailVerified) {
      throw auth_unauthorized('provider_email_unverified', 'The provider did not confirm an email address for this account.');
    }
    if (!this.config.registration_open || !(await this.settings.get()).registration_open) throw auth_forbidden('registration_closed', 'Registration is closed.');
    if (await this.users.find_by_email(profile.email)) {
      throw auth_conflict('account_link_required', 'Sign in to your existing account, then link this provider from your settings.');
    }
    return this.sign_up(provider, profile, profile.email);
  }

  private async known_user(user_id: string): Promise<ResolvedUser> {
    const user = await this.users.find_by_id(user_id);
    if (!user || user.status !== 'active') throw auth_forbidden('account_unavailable', 'This account cannot sign in.');
    return { id: user._id };
  }

  private async sign_up(provider: AuthProviderId, profile: OidcProfile, email: string): Promise<ResolvedUser> {
    try {
      const user = await this.users.create_provider_user({ email, display_name: profile.name ?? '' });
      await this.identities.create({
        _id: new_uuid_v7(), user_id: user._id, provider, subject: profile.subject, email, created_at: new Date(),
        ...(profile.name && { display_name: profile.name }),
      });
      return { id: user._id };
    } catch (error) {
      if (!(error instanceof DuplicateKeyError)) throw error;
      // A concurrent request for the same person won the race: continue as that account.
      const winner = await this.identities.find_by_subject(provider, profile.subject);
      if (winner) return this.known_user(winner.user_id);
      throw auth_conflict('account_link_required', 'Sign in to your existing account, then link this provider from your settings.');
    }
  }
}
