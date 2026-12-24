import { z } from 'zod';
import { page_query_schema } from '../../platform/pagination/page.domain.js';
import { MAX_COMMENT_LENGTH } from '../domain/comment.domain.js';
import { REACTION_KINDS } from '../domain/reaction.domain.js';
import { MAX_SHARE_NOTE } from '../domain/share.domain.js';

export const comment_text_schema = z.object({ body: z.string().trim().min(1).max(MAX_COMMENT_LENGTH) }).strict();
export const comment_add_schema = comment_text_schema.extend({ parent_id: z.string().min(1).max(64).optional() }).strict();
export const reaction_schema_body = z.object({ kind: z.enum(REACTION_KINDS) }).strict();
export const share_schema_body = z.object({ note: z.string().trim().max(MAX_SHARE_NOTE).optional() }).strict();
export const comment_page_query_schema = page_query_schema.strict();
export const comment_delete_query_schema = z.object({ version: z.coerce.number().int().min(1) }).strict();
export const id_param_schema = z.string().min(1).max(64);

export type CommentAddBody = z.infer<typeof comment_add_schema>;
export type ReactionBody = z.infer<typeof reaction_schema_body>;
export type ShareBody = z.infer<typeof share_schema_body>;
export type CommentTextBody = z.infer<typeof comment_text_schema>;
export type CommentPageQuery = z.infer<typeof comment_page_query_schema>;
