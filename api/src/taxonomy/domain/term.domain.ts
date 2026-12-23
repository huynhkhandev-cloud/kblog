export const TERM_KINDS = ['category', 'tag'] as const;
export type TermKind = (typeof TERM_KINDS)[number];

export const TERM_STATUSES = ['active', 'retired'] as const;
export type TermStatus = (typeof TERM_STATUSES)[number];

export interface Term {
  readonly _id: string;
  readonly kind: TermKind;
  readonly slug: string;
  readonly name: string;
  readonly status: TermStatus;
  readonly version: number;
  readonly created_at: Date;
  readonly updated_at: Date;
}

export interface TermPatch {
  readonly name?: string;
  readonly status?: TermStatus;
}
