import type { Term, TermKind, TermPatch, TermStatus } from '../domain/term.domain.js';

export interface TermFilter {
  readonly kind: TermKind;
  readonly status?: TermStatus;
  readonly before?: { readonly t: Date; readonly i: string };
  readonly limit: number;
}

export abstract class TermsRepository {
  /** Throws `DuplicateKeyError` when kind and slug already exist. */
  abstract insert(term: Term): Promise<void>;
  abstract find_by_id(id: string): Promise<Term | null>;
  abstract find_by_slug(kind: TermKind, slug: string): Promise<Term | null>;
  /** Newest first; returns up to `limit + 1` rows so the caller can tell whether more remain. */
  abstract find(filter: TermFilter): Promise<readonly Term[]>;
  /** Applies the patch only if `version` still matches; null when stale or missing. */
  abstract update(id: string, patch: TermPatch, version: number): Promise<Term | null>;
  /** Deletes for good, only at this version. For a term nothing refers to. */
  abstract remove(id: string, version: number): Promise<boolean>;
}
