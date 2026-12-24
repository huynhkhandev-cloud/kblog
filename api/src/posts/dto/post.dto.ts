import { z } from 'zod';
import { page_query_schema } from '../../platform/pagination/page.domain.js';
import { MAX_MARKDOWN_LENGTH, MAX_TAGS } from '../domain/post.domain.js';

const id = z.string().min(1).max(64);
const tag_ids = z.array(id).max(MAX_TAGS).refine((ids) => new Set(ids).size === ids.length, { message: 'Tags must be unique.' });
const version = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);

export const copy_schema = z.object({
  title: z.string().trim().min(1).max(160),
  markdown: z.string().max(MAX_MARKDOWN_LENGTH),
  category_id: id.optional(),
  tag_ids,
  cover_id: id.optional(),
  cover_alt: z.string().trim().min(1).max(160).optional(),
  ai_assisted: z.literal(true).optional(),
}).strict().refine((v) => (v.cover_id === undefined) === (v.cover_alt === undefined), { message: 'cover_id and cover_alt go together.' });

const working_change_schema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  markdown: z.string().max(MAX_MARKDOWN_LENGTH).optional(),
  category_id: id.nullable().optional(),
  tag_ids: tag_ids.optional(),
  cover_id: id.nullable().optional(),
  cover_alt: z.string().trim().min(1).max(160).optional(),
  ai_assisted: z.literal(true).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: 'Supply at least one field to change.' });

export const save_copy_schema = z.object({ working: working_change_schema, version }).strict();
export const preview_schema = z.object({ markdown: z.string().max(MAX_MARKDOWN_LENGTH) }).strict();
export const revision_schema = z.object({ version }).strict();
export const delete_query_schema = z.object({ version: z.coerce.number().int().min(1) }).strict();
export const own_list_query_schema = page_query_schema.extend({ status: z.enum(['draft', 'published', 'archived', 'hidden']).optional() }).strict();
export const public_list_query_schema = page_query_schema.extend({
  q: z.string().trim().min(1).max(100).regex(/^[\p{L}\p{N}\s'-]+$/u, 'Search supports words only.').optional(),
  author_id: id.optional(), category_id: id.optional(), tag_id: id.optional(),
}).strict();
export const post_id_schema = id;
export const size_param_schema = z.enum(['small', 'large']);
export const handle_param_schema = z.string().regex(/^[a-z0-9_]{3,30}$/);
export const slug_param_schema = z.string().min(1).max(100).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

export type CopyBody = z.infer<typeof copy_schema>;
export type SaveCopyBody = z.infer<typeof save_copy_schema>;
export type RevisionBody = z.infer<typeof revision_schema>;
export type OwnListQuery = z.infer<typeof own_list_query_schema>;
export type PublicListQuery = z.infer<typeof public_list_query_schema>;
