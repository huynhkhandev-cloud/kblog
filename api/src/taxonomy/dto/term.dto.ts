import { z } from 'zod';
import { page_query_schema } from '../../platform/pagination/page.domain.js';
import { TERM_KINDS, TERM_STATUSES } from '../domain/term.domain.js';

const slug = z.string().min(1).max(80).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const reason = z.string().trim().min(1).max(500);

export const new_term_schema = z.object({
  kind: z.enum(TERM_KINDS), slug, name: z.string().trim().min(1).max(60), reason,
}).strict();

export const term_change_schema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  status: z.enum(TERM_STATUSES).optional(),
  version: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  reason,
}).strict().refine((value) => Object.keys(value).length >= 3, { message: 'Supply a name, a status or both.' });

export const term_list_query_schema = page_query_schema.extend({
  kind: z.enum(TERM_KINDS),
  status: z.enum(TERM_STATUSES).optional(),
}).strict();

export const term_id_schema = z.string().min(1).max(64);
export const term_slug_params = z.object({ kind: z.enum(TERM_KINDS), slug });

export type NewTermBody = z.infer<typeof new_term_schema>;
export type TermChangeBody = z.infer<typeof term_change_schema>;
export type TermListQuery = z.infer<typeof term_list_query_schema>;
