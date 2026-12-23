import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { AuditEvent } from '../domain/audit.event.domain.js';
import { AUDIT_COLLECTION } from '../schemas/audit.event.schema.js';
import { AuditRepository, type AuditFilter } from './audit.repository.js';

export const AUDIT_MODEL = AUDIT_COLLECTION;

@Injectable()
export class AuditMongoRepository extends AuditRepository {
  constructor(@InjectModel(AUDIT_MODEL) private readonly model: Model<AuditEvent>) {
    super();
  }

  async insert(event: AuditEvent): Promise<void> {
    await this.model.create(event);
  }

  async find(filter: AuditFilter): Promise<readonly AuditEvent[]> {
    const query: Record<string, unknown> = {
      ...(filter.actor_id && { actor_id: filter.actor_id }),
      ...(filter.action && { action: filter.action }),
      ...(filter.before && { $or: [{ created_at: { $lt: filter.before.t } }, { created_at: filter.before.t, _id: { $lt: filter.before.i } }] }),
    };
    return (await this.model.find(query).sort({ created_at: -1, _id: -1 }).limit(filter.limit + 1).lean()) as AuditEvent[];
  }

  async find_from(from: Date | undefined, limit: number): Promise<readonly AuditEvent[]> {
    const query = from ? { created_at: { $gte: from } } : {};
    return (await this.model.find(query).sort({ created_at: 1, _id: 1 }).limit(limit).lean()) as AuditEvent[];
  }
}
