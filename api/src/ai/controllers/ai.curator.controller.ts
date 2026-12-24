import { Body, Controller, Get, HttpCode, Inject, Param, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { z } from 'zod';
import type { User } from '../../identity/domain/user.domain.js';
import { RolePolicy } from '../../identity/policies/role.policy.js';
import { RequestId } from '../../platform/request/request.id.middleware.js';
import { TERM_KINDS, type TermKind } from '../../taxonomy/domain/term.domain.js';
import { AI_CONFIG } from '../config/ai.config.tokens.js';
import type { AiConfig } from '../config/ai.config.js';
import type { Curation } from '../repositories/ai.delegation.repository.js';
import { AiCuratorService } from '../services/ai.curator.service.js';

const kind_param = z.enum(TERM_KINDS);
const switch_body = z.object({ enabled: z.boolean() }).strict();

@Controller('console/ai/terms')
export class AiCuratorController {
  constructor(private readonly curator: AiCuratorService, @Inject(AI_CONFIG) private readonly config: AiConfig) {}

  @Get(':kind')
  @Can(RolePolicy, 'staff')
  async read(@Param('kind', { schema: kind_param }) kind: TermKind): Promise<Curation & { name: string }> {
    return { name: this.config.bot_name, ...(await this.curator.read(kind)) };
  }

  @Patch(':kind')
  @Can(RolePolicy, 'admin')
  set(@CurrentUser() me: User, @RequestId() request_id: string, @Param('kind', { schema: kind_param }) kind: TermKind, @Body({ schema: switch_body }) body: z.infer<typeof switch_body>): Promise<Curation> {
    return this.curator.set(kind, body.enabled, me._id, request_id);
  }

  @Post(':kind/run')
  @HttpCode(200)
  @Can(RolePolicy, 'admin')
  run(@Param('kind', { schema: kind_param }) kind: TermKind): Promise<Curation> {
    return this.curator.curate(kind);
  }
}
