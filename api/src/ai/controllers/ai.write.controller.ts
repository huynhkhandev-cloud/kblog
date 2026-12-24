import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { User } from '../../identity/domain/user.domain.js';
import { RolePolicy } from '../../identity/policies/role.policy.js';
import { write_request_schema, type WriteRequest } from '../dto/ai.write.dto.js';
import { AiWriteService, type Written } from '../services/ai.write.service.js';

@Controller('me/ai')
export class AiWriteController {
  constructor(private readonly writer: AiWriteService) {}

  @Post('write')
  @HttpCode(200)
  @Can(RolePolicy, 'writer')
  write(@CurrentUser() me: User, @Body({ schema: write_request_schema }) body: WriteRequest): Promise<Written> {
    return this.writer.write(me._id, body);
  }
}
