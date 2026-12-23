import { Controller, Get, Query } from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { z } from 'zod';
import { RolePolicy } from '../../identity/policies/role.policy.js';
import { CursorCodec } from '../../platform/pagination/cursor.codec.js';
import { page_query_schema, type Page } from '../../platform/pagination/page.domain.js';
import { build_page, decode_or_400 } from '../../platform/pagination/page.util.js';
import { AuditService } from '../services/audit.service.js';

const query_schema = page_query_schema.extend({
  actor_id: z.string().min(1).max(64).optional(),
  action: z.string().min(1).max(64).optional(),
}).strict();

export interface AuditEventView {
  readonly id: string;
  readonly actor_id: string;
  readonly action: string;
  readonly target_type: string;
  readonly target_id: string;
  readonly reason: string;
  readonly request_id: string;
  readonly result: 'success';
  readonly created_at: string;
}

@Controller('console/audit')
export class AuditController {
  constructor(private readonly audit: AuditService, private readonly cursors: CursorCodec) {}

  @Get()
  @Can(RolePolicy, 'admin')
  async list_audit(@Query({ schema: query_schema }) query: z.infer<typeof query_schema>): Promise<Page<AuditEventView>> {
    const scope = { route: 'list_audit', filters: { actor_id: query.actor_id, action: query.action } };
    const position = decode_or_400(this.cursors, query.cursor, scope);
    const rows = await this.audit.list({
      ...(query.actor_id && { actor_id: query.actor_id }), ...(query.action && { action: query.action }),
      ...(position && { before: { t: new Date(position.t), i: position.i } }), limit: query.limit,
    });
    const page = build_page(rows, query.limit, this.cursors, scope, (row) => ({ t: row.created_at.toISOString(), i: row._id }));
    return {
      next_cursor: page.next_cursor,
      items: page.items.map((row) => ({
        id: row._id, actor_id: row.actor_id, action: row.action, target_type: row.target_type, target_id: row.target_id,
        reason: row.reason, request_id: row.request_id, result: row.result, created_at: row.created_at.toISOString(),
      })),
    };
  }
}
