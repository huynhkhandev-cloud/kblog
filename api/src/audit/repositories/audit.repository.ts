import type { AuditEvent } from '../domain/audit.event.domain.js';

export interface AuditFilter {
  readonly actor_id?: string;
  readonly action?: string;
  /** Rows strictly older than this (time, id) position. */
  readonly before?: { readonly t: Date; readonly i: string };
  readonly limit: number;
}

export abstract class AuditRepository {
  abstract insert(event: AuditEvent): Promise<void>;
  /** Newest first, by `created_at` then id. */
  abstract find(filter: AuditFilter): Promise<readonly AuditEvent[]>;
  /** Oldest first: events at or after `from`, for incremental export. */
  abstract find_from(from: Date | undefined, limit: number): Promise<readonly AuditEvent[]>;
}
