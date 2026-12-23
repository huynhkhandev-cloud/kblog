import type { Report, ReportStatus, ReportTarget } from '../domain/report.domain.js';

export interface ReportFilter {
  readonly status: ReportStatus;
  readonly before?: { readonly t: Date; readonly i: string };
  readonly limit: number;
}

export abstract class ReportsRepository {
  /** Inserts, or returns the reporter's existing open case on the same target. `created` tells which. */
  abstract open_case(report: Report): Promise<{ readonly report: Report; readonly created: boolean }>;
  abstract find_by_id(id: string): Promise<Report | null>;
  abstract find(filter: ReportFilter): Promise<readonly Report[]>;
  /** Closes an open case at a version. */
  abstract close(id: string, version: number, status: 'resolved' | 'dismissed', resolution: string, closed_by: string): Promise<Report | null>;
  abstract find_open_for(target_type: ReportTarget, target_id: string): Promise<readonly Report[]>;
}
