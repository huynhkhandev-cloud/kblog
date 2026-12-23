import { z } from 'zod';
import { page_query_schema } from '../../platform/pagination/page.domain.js';
import { MAX_COMMENT_LENGTH } from '../domain/comment.domain.js';

export const comment_text_schema = z.object({ body: z.string().trim().min(1).max(MAX_COMMENT_LENGTH) }).strict();
export const comment_page_query_schema = page_query_schema.strict();
export const comment_delete_query_schema = z.object({ version: z.coerce.number().int().min(1) }).strict();
export const id_param_schema = z.string().min(1).max(64);

export type CommentTextBody = z.infer<typeof comment_text_schema>;
export type CommentPageQuery = z.infer<typeof comment_page_query_schema>;
