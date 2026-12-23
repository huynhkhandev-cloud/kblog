import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../../../audit/services/audit.service.js';
import type { User, UserRole, UserStatus } from '../../domain/user.domain.js';
import { UsersRepository, type AccountFilter } from '../repositories/users.repository.js';

export interface AccessChange {
  readonly role?: UserRole;
  readonly status?: Exclude<UserStatus, 'pending'>;
  readonly version: number;
  readonly reason: string;
}

@Injectable()
export class AccountsAdminService {
  constructor(private readonly users: UsersRepository, private readonly audit: AuditService) {}

  list(filter: AccountFilter) {
    return this.users.list(filter);
  }

  async get(id: string): Promise<User> {
    const user = await this.users.find_by_id(id);
    if (!user) throw new NotFoundException({ code: 'not_found', message: 'No such account.' });
    return user;
  }

  /** Changes role, status or both on another verified account; stale versions and self-lockout are refused. */
  async change(id: string, change: AccessChange, actor_id: string, request_id: string): Promise<User> {
    const target = await this.get(id);
    if (target._id === actor_id) throw new ForbiddenException({ code: 'self_change', message: 'You cannot change your own role or status.' });
    if (target.status === 'pending' || !target.verified_at) throw new ConflictException({ code: 'unverified', message: 'Only verified accounts can change.' });
    const { version, reason, ...patch } = change;
    const removes_admin = target.role === 'admin' && target.status === 'active' && (patch.role !== undefined && patch.role !== 'admin' || patch.status === 'suspended');
    if (removes_admin && (await this.users.count_active_admins()) <= 1) {
      throw new ConflictException({ code: 'last_admin', message: 'The last active administrator cannot be removed.' });
    }
    const next = await this.users.change_access(id, version, patch);
    if (!next) throw new ConflictException({ code: 'version_conflict', message: 'The account changed since you loaded it.' });
    await this.audit.record({ actor_id, action: 'change_account', target_type: 'user', target_id: id, reason, request_id });
    return next;
  }
}
