import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry, PasswordResetHandler, type PasswordResetAccount, type PasswordResetLink,
} from '@nestjs/authentication';
import { MailOutboxService } from '../../mail/services/mail.outbox.service.js';
import { UsersService } from '../../users/services/users.service.js';

const RESET_MIN_LENGTH = 12;

@Injectable()
export class KbogPasswordResetHandler extends PasswordResetHandler {
  constructor(private readonly users: UsersService, private readonly mail: MailOutboxService, registry: AuthenticationRegistry) {
    super();
    registry.registerHandler('passwordReset', this);
  }

  /** Social-only accounts have no hash: they may still set a password through this flow. */
  async findUser(email: string): Promise<PasswordResetAccount | null> {
    const user = await this.users.find_by_email(email);
    return user && user.status !== 'suspended' ? { id: user._id, email: user.email, passwordHash: user.password_hash ?? null } : null;
  }

  async send(link: PasswordResetLink): Promise<void> {
    await this.mail.send_action('password_reset', link.email, 'Reset your password',
      `Use this link to choose a new password. It works once and expires soon.\n\n${link.url}\n\nIf you did not ask for this, ignore this message.`);
  }

  async updatePassword(user_id: string, password_hash: string): Promise<void> {
    await this.users.set_password_hash(user_id, password_hash);
  }

  validateNewPassword(_account: PasswordResetAccount, password: string): void {
    if (password.length < RESET_MIN_LENGTH) throw new RangeError('The password is too short');
  }
}
