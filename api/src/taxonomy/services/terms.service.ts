import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../../audit/services/audit.service.js';
import { DuplicateKeyError } from '../../identity/domain/duplicate.key.error.js';
import { new_uuid_v7 } from '../../platform/id/uuid.v7.util.js';
import type { Term, TermKind, TermPatch, TermStatus } from '../domain/term.domain.js';
import { TermsRepository, type TermFilter } from '../repositories/terms.repository.js';

export interface NewTermInput {
  readonly kind: TermKind;
  readonly slug: string;
  readonly name: string;
  readonly reason: string;
}

export interface TermChangeInput extends TermPatch {
  readonly version: number;
  readonly reason: string;
}

@Injectable()
export class TermsService {
  constructor(private readonly terms: TermsRepository, private readonly audit: AuditService) {}

  list(filter: TermFilter): Promise<readonly Term[]> {
    return this.terms.find(filter);
  }

  /** Resolves retired terms too, so existing links keep working. */
  async get_by_slug(kind: TermKind, slug: string): Promise<Term> {
    const found = await this.terms.find_by_slug(kind, slug);
    if (!found) throw new NotFoundException({ code: 'not_found', message: 'No such term.' });
    return found;
  }

  async create(input: NewTermInput, actor_id: string, request_id: string): Promise<Term> {
    const now = new Date();
    const term: Term = { _id: new_uuid_v7(), kind: input.kind, slug: input.slug, name: input.name, status: 'active', version: 1, created_at: now, updated_at: now };
    try {
      await this.terms.insert(term);
    } catch (error) {
      if (error instanceof DuplicateKeyError) throw new ConflictException({ code: 'slug_taken', message: 'A term with this kind and slug already exists.' });
      throw error;
    }
    await this.audit.record({ actor_id, action: 'create_term', target_type: 'term', target_id: term._id, reason: input.reason, request_id });
    return term;
  }

  /** Renames or retires/reactivates in place. Kind and slug never change. A stale `version` is a 409. */
  async change(id: string, change: TermChangeInput, actor_id: string, request_id: string): Promise<Term> {
    const { version, reason, ...patch } = change;
    const next = await this.terms.update(id, patch, version);
    if (!next) {
      if (!(await this.terms.find_by_id(id))) throw new NotFoundException({ code: 'not_found', message: 'No such term.' });
      throw new ConflictException({ code: 'version_conflict', message: 'The term changed since you loaded it.' });
    }
    await this.audit.record({ actor_id, action: 'change_term', target_type: 'term', target_id: id, reason, request_id });
    return next;
  }
}

export type { TermStatus };
