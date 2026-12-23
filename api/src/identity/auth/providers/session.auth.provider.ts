import { Injectable } from '@nestjs/common';
import { AuthenticationRegistry, SessionCookieProvider, type SessionRecord } from '@nestjs/authentication';
import type { User } from '../../domain/user.domain.js';
import { UsersService } from '../../users/services/users.service.js';

/** Resolves the signed-in account from the session cookie on every request, so a suspension takes effect at once. */
@Injectable()
export class SessionAuthProvider extends SessionCookieProvider<User> {
  constructor(private readonly users: UsersService, registry: AuthenticationRegistry) {
    super();
    registry.registerProvider(this);
  }

  protected async validate(session: SessionRecord): Promise<User | null> {
    const user = await this.users.find_by_id(session.userId);
    return user?.status === 'active' ? user : null;
  }
}
