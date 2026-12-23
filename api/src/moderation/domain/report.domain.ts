export const REPORT_TARGETS = ['post', 'comment'] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];
export const REPORT_REASONS = ['spam', 'abuse', 'copyright', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_STATUSES = ['open', 'resolved', 'dismissed'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export interface Report {
  readonly _id: string;
  readonly reporter_id: string;
  readonly target_type: ReportTarget;
  readonly target_id: string;
  readonly reason: ReportReason;
  readonly detail?: string;
  readonly status: ReportStatus;
  readonly version: number;
  readonly created_at: Date;
  readonly closed_at?: Date;
  readonly closed_by?: string;
  readonly resolution?: string;
}
