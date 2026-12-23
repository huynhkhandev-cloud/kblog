import { Injectable } from '@nestjs/common';
import { new_uuid_v7 } from '../../platform/id/uuid.v7.util.js';
import { AUDIT_RETENTION_DAYS, type NewAuditEvent } from '../domain/audit.event.domain.js';
import { AuditRepository, type AuditFilter } from '../repositories/audit.repository.js';

const DAY_MS = 86_400_000;

@Injectable()
export class AuditService {
  constructor(private readonly events: AuditRepository) {}

  /** Appends the action and target. Never pass a private payload. */
  async record(event: NewAuditEvent): Promise<void> {
    const now = new Date();
    await this.events.insert({
      ...event, _id: new_uuid_v7(), result: 'success', created_at: now, expires_at: new Date(now.getTime() + AUDIT_RETENTION_DAYS * DAY_MS),
    });
  }

  list(filter: AuditFilter) {
    return this.events.find(filter);
  }
}
