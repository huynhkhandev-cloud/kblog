import { Policy } from '@nestjs/authorization';
import type { User } from '../domain/user.domain.js';

const WRITER_ROLES: readonly User['role'][] = ['author', 'editor', 'admin'];
const STAFF_ROLES: readonly User['role'][] = ['editor', 'admin'];

const is_active = (user: User | null): user is User => user?.status === 'active';

/** Role checks used by route decorators. Ownership of a record is checked by the owning service. */
@Policy()
export class RolePolicy {
  /** Any active reader, author, editor or admin. */
  member(user: User | null): boolean {
    return is_active(user);
  }

  writer(user: User | null): boolean {
    return is_active(user) && WRITER_ROLES.includes(user.role);
  }

  staff(user: User | null): boolean {
    return is_active(user) && STAFF_ROLES.includes(user.role);
  }

  admin(user: User | null): boolean {
    return is_active(user) && user.role === 'admin';
  }
}
