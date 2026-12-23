import { Controller, Delete, Get, HttpCode, NotFoundException, Param } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { z } from 'zod';
import { RolePolicy } from '../../policies/role.policy.js';
import { AUTH_PROVIDER_IDS } from '../../domain/auth.provider.domain.js';
import type { User } from '../../domain/user.domain.js';
import { IdentitiesService, type LoginMethodsView } from '../services/identities.service.js';

const provider_schema = z.enum(AUTH_PROVIDER_IDS);

@Controller('me/identities')
export class IdentitiesController {
  constructor(private readonly identities: IdentitiesService) {}

  @Get()
  @Can(RolePolicy, 'member')
  list(@CurrentUser() user: User): Promise<LoginMethodsView> {
    return this.identities.list(user._id);
  }

  @Delete(':provider')
  @Can(RolePolicy, 'member')
  @HttpCode(204)
  async unlink(@CurrentUser() user: User, @Param('provider') raw: string): Promise<void> {
    const provider = provider_schema.safeParse(raw);
    if (!provider.success) throw new NotFoundException({ code: 'unknown_provider', message: 'Unknown sign-in provider.' });
    await this.identities.unlink(user._id, provider.data);
  }
}
