import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { User } from '../../identity/domain/user.domain.js';
import { RolePolicy } from '../../identity/policies/role.policy.js';
import { CursorCodec } from '../../platform/pagination/cursor.codec.js';
import type { Page } from '../../platform/pagination/page.domain.js';
import { build_page, decode_or_400 } from '../../platform/pagination/page.util.js';
import { RequestId } from '../../platform/request/request.id.middleware.js';
import type { Term } from '../domain/term.domain.js';
import {
  new_term_schema, term_change_schema, term_id_schema, term_list_query_schema, term_slug_params,
  type NewTermBody, type TermChangeBody, type TermListQuery,
} from '../dto/term.dto.js';
import { TermsService } from '../services/terms.service.js';

export interface TermView {
  readonly id: string;
  readonly kind: string;
  readonly slug: string;
  readonly name: string;
  readonly status: string;
  readonly version: number;
}

const to_view = (term: Term): TermView => ({ id: term._id, kind: term.kind, slug: term.slug, name: term.name, status: term.status, version: term.version });

@Controller()
export class TermsController {
  constructor(private readonly terms: TermsService, private readonly cursors: CursorCodec) {}

  @Public()
  @Get('public/terms')
  async list_terms(@Query({ schema: term_list_query_schema }) query: TermListQuery): Promise<Page<TermView>> {
    const scope = { route: 'list_terms', filters: { kind: query.kind, status: query.status } };
    const position = decode_or_400(this.cursors, query.cursor, scope);
    const rows = await this.terms.list({
      kind: query.kind, ...(query.status && { status: query.status }),
      ...(position && { before: { t: new Date(position.t), i: position.i } }), limit: query.limit,
    });
    const page = build_page(rows, query.limit, this.cursors, scope, (row) => ({ t: row.created_at.toISOString(), i: row._id }));
    return { items: page.items.map(to_view), next_cursor: page.next_cursor };
  }

  @Public()
  @Get('public/terms/:kind/:slug')
  async get_term(@Param({ schema: term_slug_params }) params: { kind: Term['kind']; slug: string }): Promise<TermView> {
    return to_view(await this.terms.get_by_slug(params.kind, params.slug));
  }

  @Post('console/terms')
  @HttpCode(201)
  @Can(RolePolicy, 'admin')
  async create_term(
    @CurrentUser() actor: User, @RequestId() request_id: string, @Body({ schema: new_term_schema }) body: NewTermBody,
  ): Promise<TermView> {
    return to_view(await this.terms.create(body, actor._id, request_id));
  }

  @Patch('console/terms/:id')
  @Can(RolePolicy, 'admin')
  async change_term(
    @CurrentUser() actor: User, @RequestId() request_id: string,
    @Param('id', { schema: term_id_schema }) id: string, @Body({ schema: term_change_schema }) body: TermChangeBody,
  ): Promise<TermView> {
    return to_view(await this.terms.change(id, body, actor._id, request_id));
  }
}
