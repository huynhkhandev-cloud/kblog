export type UserRole = 'reader' | 'author' | 'editor' | 'admin';
export type UserStatus = 'pending' | 'active' | 'suspended';

/** A social-only account has no `password_hash` until the owner completes a reset. */
export interface User {
  readonly _id: string;
  readonly email: string;
  readonly handle: string;
  readonly display_name: string;
  readonly password_hash?: string;
  readonly role: UserRole;
  readonly status: UserStatus;
  readonly verified_at?: Date;
  readonly author_since?: Date;
  /** The site's automated writer. Shown with an AI label wherever it appears. */
  readonly is_ai?: boolean;
  readonly terms_version?: string;
  readonly follow_count: number;
  readonly auth_version: number;
  readonly version: number;
  readonly created_at: Date;
  readonly updated_at: Date;
}
