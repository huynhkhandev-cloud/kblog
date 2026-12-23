import type { User } from '../../domain/user.domain.js';

/** The `Profile` of the contract. Never carries the hash or internal counters. */
export interface Profile {
  readonly id: string;
  readonly handle: string;
  readonly display_name: string;
  readonly email: string;
  readonly role: User['role'];
  readonly status: User['status'];
  readonly version: number;
  readonly can_enroll: boolean;
}

export function to_profile(user: User): Profile {
  return {
    id: user._id, handle: user.handle, display_name: user.display_name, email: user.email, role: user.role,
    status: user.status, version: user.version, can_enroll: user.role === 'reader' && user.status === 'active',
  };
}
