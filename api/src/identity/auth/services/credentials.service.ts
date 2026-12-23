import { Inject, Injectable, Logger } from '@nestjs/common';
import { EmailVerificationService, PasswordHasher } from '@nestjs/authentication';
import { auth_conflict, auth_forbidden, auth_unauthorized } from '../../domain/auth.exception.js';
import { DuplicateKeyError } from '../../domain/duplicate.key.error.js';
import { SettingsService } from '../../../settings/services/settings.service.js';
import { UsersService } from '../../users/services/users.service.js';
import type { AuthConfig } from '../config/auth.config.js';
import { AUTH_CONFIG } from '../config/auth.config.token.js';

export interface RegistrationInput {
  readonly email: string;
  readonly password: string;
  readonly display_name: string;
  readonly handle: string;
}

@Injectable()
export class CredentialsService {
  private readonly logger = new Logger(CredentialsService.name);

  constructor(
    private readonly users: UsersService,
    private readonly hasher: PasswordHasher,
    private readonly verification: EmailVerificationService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    private readonly settings: SettingsService,
  ) {}

  /**
   * Creates a pending account and mails a verification link. A taken address looks the same
   * to the caller, so the form cannot be used to learn who is registered.
   */
  async register(input: RegistrationInput): Promise<void> {
    if (!this.config.registration_open || !(await this.settings.get()).registration_open) throw auth_forbidden('registration_closed', 'Registration is closed.');
    const email = input.email.trim().toLowerCase();
    if (await this.users.find_by_email(email)) {
      this.logger.log('Registration for an address that already has an account was ignored.');
      return;
    }
    try {
      const user = await this.users.create_pending_user({
        email, handle: input.handle, display_name: input.display_name, password_hash: await this.hasher.hash(input.password),
      });
      await this.verification.send({ id: user._id, email: user.email });
    } catch (error) {
      if (error instanceof DuplicateKeyError && error.key === 'email') return; // lost a race to the same address
      if (error instanceof DuplicateKeyError && error.key === 'handle') throw auth_conflict('handle_taken', 'That handle is already taken.');
      throw error;
    }
  }

  /** The password is checked first and always, so timing and the answer never reveal whether an email exists. */
  async verify_credentials(email: string, password: string): Promise<{ id: string }> {
    const user = await this.users.find_by_email(email);
    const valid = await this.hasher.verify(password, user?.password_hash);
    if (!valid || !user) throw auth_unauthorized('invalid_credentials', 'Email or password is incorrect.');
    if (user.status === 'suspended') throw auth_forbidden('account_unavailable', 'This account cannot sign in.');
    if (user.status === 'pending') throw auth_forbidden('email_unverified', 'Confirm your email address to sign in.');
    return { id: user._id };
  }
}
