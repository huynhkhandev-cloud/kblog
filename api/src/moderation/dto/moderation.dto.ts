import { z } from 'zod';
import { page_query_schema } from '../../platform/pagination/page.domain.js';
import { REPORT_REASONS, REPORT_STATUSES, REPORT_TARGETS } from '../domain/report.domain.js';

const version = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);
const reason = z.string().trim().min(1).max(500);

export const new_report_schema = z.object({
  target_type: z.enum(REPORT_TARGETS), target_id: z.string().min(1).max(64), reason: z.enum(REPORT_REASONS), detail: z.string().trim().min(1).max(500).optional(),
}).strict();
export const disposition_schema = z.object({ status: z.enum(['resolved', 'dismissed']), resolution: reason, version }).strict();
export const post_decision_schema = z.object({ action: z.enum(['hide', 'clear']), version, reason }).strict();
export const comment_decision_schema = z.object({ action: z.enum(['approve', 'hide']), version, reason }).strict();

export const report_list_query_schema = page_query_schema.extend({ status: z.enum(REPORT_STATUSES) }).strict();
export const staff_post_query_schema = page_query_schema.extend({ status: z.enum(['published', 'archived', 'hidden']) }).strict();
export const comment_queue_query_schema = page_query_schema.extend({ status: z.enum(['visible', 'pending', 'hidden']) }).strict();
export const staff_id_schema = z.string().min(1).max(64);

export type NewReportBody = z.infer<typeof new_report_schema>;
export type DispositionBody = z.infer<typeof disposition_schema>;
export type PostDecisionBody = z.infer<typeof post_decision_schema>;
export type CommentDecisionBody = z.infer<typeof comment_decision_schema>;
export type ReportListQuery = z.infer<typeof report_list_query_schema>;
export type StaffPostQuery = z.infer<typeof staff_post_query_schema>;
export type CommentQueueQuery = z.infer<typeof comment_queue_query_schema>;
