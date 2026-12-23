import { Injectable } from '@nestjs/common';
import { AuthenticationRegistry, EmailVerificationHandler, type EmailVerificationLink } from '@nestjs/authentication';
import type { User } from '../../domain/user.domain.js';
import { MailOutboxService } from '../../mail/services/mail.outbox.service.js';
import { UsersService } from '../../users/services/users.service.js';

@Injectable()
export class KbogEmailVerificationHandler extends EmailVerificationHandler {
  constructor(private readonly users: UsersService, private readonly mail: MailOutboxService, registry: AuthenticationRegistry) {
    super();
    registry.registerHandler('emailVerification', this);
  }

  async send(link: EmailVerificationLink): Promise<void> {
    await this.mail.send_action('email_verification', link.email, 'Confirm your email address',
      `Confirm this address to finish setting up your account.\n\n${link.url}\n\nIf you did not sign up, ignore this message.`);
  }

  markVerified(user_id: string, email: string): Promise<boolean> {
    return this.users.mark_verified(user_id, email);
  }

  isVerified(user: unknown): boolean {
    return (user as User).verified_at !== undefined;
  }
}
