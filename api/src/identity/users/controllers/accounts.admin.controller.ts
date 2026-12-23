import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { z } from 'zod';
import { CursorCodec } from '../../../platform/pagination/cursor.codec.js';
import { page_query_schema, type Page } from '../../../platform/pagination/page.domain.js';
import { build_page, decode_or_400 } from '../../../platform/pagination/page.util.js';
import { RequestId } from '../../../platform/request/request.id.middleware.js';
import type { User } from '../../domain/user.domain.js';
import { RolePolicy } from '../../policies/role.policy.js';
import { AccountsAdminService } from '../services/accounts.admin.service.js';

const list_query = page_query_schema.extend({
  status: z.enum(['pending', 'active', 'suspended']).optional(),
  email: z.string().trim().toLowerCase().email().max(254).optional(),
}).strict();

const change_body = z.object({
  role: z.enum(['reader', 'author', 'editor', 'admin']).optional(),
  status: z.enum(['active', 'suspended']).optional(),
  version: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  reason: z.string().trim().min(1).max(500),
}).strict().refine((value) => Object.keys(value).length >= 3, { message: 'Supply a role, a status or both.' });

const id_schema = z.string().min(1).max(64);

export interface AccountView {
  readonly id: string; readonly handle: string; readonly display_name: string; readonly email: string; readonly role: string;
  readonly status: string; readonly version: number; readonly can_enroll: boolean; readonly created_at: string;
}

const view = (u: User): AccountView => ({
  id: u._id, handle: u.handle, display_name: u.display_name, email: u.email, role: u.role, status: u.status, version: u.version,
  can_enroll: u.role === 'reader' && u.status === 'active' && !u.author_since, created_at: u.created_at.toISOString(),
});

@Controller('console/users')
export class AccountsAdminController {
  constructor(private readonly accounts: AccountsAdminService, private readonly cursors: CursorCodec) {}

  @Get()
  @Can(RolePolicy, 'staff')
  async list_users(@Query({ schema: list_query }) query: z.infer<typeof list_query>): Promise<Page<AccountView>> {
    const scope = { route: 'list_users', filters: { status: query.status, email: query.email } };
    const position = decode_or_400(this.cursors, query.cursor, scope);
    const rows = await this.accounts.list({
      ...(query.status && { status: query.status }), ...(query.email && { email: query.email }),
      ...(position && { before: { t: new Date(position.t), i: position.i } }), limit: query.limit,
    });
    const page = build_page(rows, query.limit, this.cursors, scope, (row) => ({ t: row.created_at.toISOString(), i: row._id }));
    return { items: page.items.map(view), next_cursor: page.next_cursor };
  }

  @Get(':id')
  @Can(RolePolicy, 'staff')
  async get_user(@Param('id', { schema: id_schema }) id: string): Promise<AccountView> {
    return view(await this.accounts.get(id));
  }

  @Patch(':id')
  @Can(RolePolicy, 'admin')
  async change_user(
    @CurrentUser() me: User, @RequestId() request_id: string, @Param('id', { schema: id_schema }) id: string, @Body({ schema: change_body }) body: z.infer<typeof change_body>,
  ): Promise<AccountView> {
    return view(await this.accounts.change(id, body, me._id, request_id));
  }
}
