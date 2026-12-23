import { z } from 'zod';

export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_PAGE_LIMIT = 50;

/** `{ items, next_cursor }`, with `next_cursor: null` at exhaustion. */
export interface Page<T> {
  readonly items: readonly T[];
  readonly next_cursor: string | null;
}

export const page_query_schema = z.object({
  cursor: z.string().min(1).max(1024).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(DEFAULT_PAGE_LIMIT),
});

export type PageQuery = z.infer<typeof page_query_schema>;
