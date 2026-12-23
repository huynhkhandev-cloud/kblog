import { Injectable } from '@nestjs/common';
import type { AuditEvent } from '../domain/audit.event.domain.js';
import { AuditRepository } from '../repositories/audit.repository.js';

/** Re-read this much before the last exported time, so an event committed slightly late is not skipped. */
export const OVERLAP_MS = 60_000;
export const EXPORT_BATCH = 500;

export interface ExportCheckpoint {
  /** Time of the newest exported event. */
  readonly last_at?: string;
  /** Id to time of events exported within the overlap window, so re-reading it never writes one twice. */
  readonly recent: Readonly<Record<string, string>>;
}

export interface ExportSink {
  write(lines: readonly string[]): Promise<void>;
}

export interface ExportResult {
  readonly exported: number;
  readonly checkpoint: ExportCheckpoint;
}

/** Incremental export in chronological order with overlap and id deduplication. */
@Injectable()
export class AuditExportService {
  constructor(private readonly repository: AuditRepository) {}

  async run(checkpoint: ExportCheckpoint, sink: ExportSink): Promise<ExportResult> {
    let state = checkpoint;
    let exported = 0;
    for (;;) {
      const from = state.last_at ? new Date(new Date(state.last_at).getTime() - OVERLAP_MS) : undefined;
      const batch = (await this.repository.find_from(from, EXPORT_BATCH + Object.keys(state.recent).length))
        .filter((event) => !(event._id in state.recent))
        .slice(0, EXPORT_BATCH);
      if (batch.length === 0) return { exported, checkpoint: state };
      await sink.write(batch.map((event) => JSON.stringify(to_record(event))));
      exported += batch.length;
      const newest = batch[batch.length - 1]!.created_at;
      const horizon = newest.getTime() - OVERLAP_MS;
      const known = { ...state.recent, ...Object.fromEntries(batch.map((event) => [event._id, event.created_at.toISOString()])) };
      const recent = Object.fromEntries(Object.entries(known).filter(([, at]) => new Date(at).getTime() >= horizon));
      state = { last_at: newest.toISOString(), recent };
    }
  }
}

const to_record = (event: AuditEvent) => ({ ...event, created_at: event.created_at.toISOString(), expires_at: event.expires_at.toISOString() });
