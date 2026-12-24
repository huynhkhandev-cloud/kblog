import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { rethrow_duplicate } from '../../identity/stores/mongo/mongo.duplicate.util.js';
import type { Term, TermKind, TermPatch } from '../domain/term.domain.js';
import { TERMS_COLLECTION } from '../schemas/term.schema.js';
import { TermsRepository, type TermFilter } from './terms.repository.js';

export const TERMS_MODEL = TERMS_COLLECTION;

@Injectable()
export class TermsMongoRepository extends TermsRepository {
  constructor(@InjectModel(TERMS_MODEL) private readonly model: Model<Term>) {
    super();
  }

  async insert(term: Term): Promise<void> {
    try {
      await this.model.create(term);
    } catch (error) {
      rethrow_duplicate(error, { 'kind+slug': 'slug' });
    }
  }

  async find_by_id(id: string): Promise<Term | null> {
    return (await this.model.findById(id).lean()) as Term | null;
  }

  async find_by_slug(kind: TermKind, slug: string): Promise<Term | null> {
    return (await this.model.findOne({ kind, slug }).lean()) as Term | null;
  }

  async find(filter: TermFilter): Promise<readonly Term[]> {
    const query: Record<string, unknown> = {
      kind: filter.kind,
      ...(filter.status && { status: filter.status }),
      ...(filter.before && { $or: [{ created_at: { $lt: filter.before.t } }, { created_at: filter.before.t, _id: { $lt: filter.before.i } }] }),
    };
    return (await this.model.find(query).sort({ created_at: -1, _id: -1 }).limit(filter.limit + 1).lean()) as Term[];
  }

  async remove(id: string, version: number): Promise<boolean> {
    return (await this.model.deleteOne({ _id: id, version })).deletedCount === 1;
  }

  async update(id: string, patch: TermPatch, version: number): Promise<Term | null> {
    return (await this.model.findOneAndUpdate(
      { _id: id, version }, { $set: { ...patch, updated_at: new Date() }, $inc: { version: 1 } }, { returnDocument: 'after' },
    ).lean()) as Term | null;
  }
}
