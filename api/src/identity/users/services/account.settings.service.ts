import { Injectable, NotFoundException } from '@nestjs/common';
import { PasswordHasher, SessionService } from '@nestjs/authentication';
import { LoginThrottle } from '../../auth/services/login.throttle.js';
import { auth_conflict, auth_forbidden } from '../../domain/auth.exception.js';
import type { User } from '../../domain/user.domain.js';
import { MailOutboxService } from '../../mail/services/mail.outbox.service.js';
import { UsersRepository } from '../repositories/users.repository.js';

/** What a member can change about their own account. */
@Injectable()
export class AccountSettingsService {
  constructor(
    private readonly users: UsersRepository, private readonly hasher: PasswordHasher, private readonly sessions: SessionService,
    private readonly throttle: LoginThrottle, private readonly mail: MailOutboxService,
  ) {}

  async rename(user_id: string, display_name: string): Promise<User> {
    const user = await this.users.update(user_id, { display_name });
    if (!user) throw new NotFoundException({ code: 'account_not_found', message: 'Account not found.' });
    return user;
  }

  /**
   * Needs the current password, so a borrowed session cannot take the account over. Every other session ends.
   * An account without a password sets its first one through the emailed reset link.
   */
  async change_password(user_id: string, session_id: string, current: string, next: string): Promise<void> {
    const user = await this.users.find_by_id(user_id);
    if (!user) throw new NotFoundException({ code: 'account_not_found', message: 'Account not found.' });
    if (!user.password_hash) throw auth_conflict('no_password', 'This account has no password yet. Use the reset link to set one.');
    this.throttle.consume(`password:${user.email}`);
    if (!(await this.hasher.verify(current, user.password_hash))) throw auth_forbidden('wrong_password', 'The current password is not correct.');
    await this.users.update(user_id, { password_hash: await this.hasher.hash(next) });
    await this.sessions.revokeAll(user_id, { except: session_id });
    await this.mail.notify(user.email, 'Your password was changed',
      'Your password was changed and your other devices were signed out. If this was not you, reset your password now.');
  }

  sign_out_others(user_id: string, session_id: string): Promise<void> {
    return this.sessions.revokeAll(user_id, { except: session_id });
  }
}
