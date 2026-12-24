import { Body, ConflictException, Controller, Get, HttpCode, NotFoundException, Patch, Post } from '@nestjs/common';
import { CurrentSession, CurrentUser, type SessionRecord } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { z } from 'zod';
import { enrollment_schema, password_change_schema, profile_patch_schema } from '../../auth/dto/auth.dto.js';
import type { User } from '../../domain/user.domain.js';
import { RolePolicy } from '../../policies/role.policy.js';
import { to_profile, type Profile } from '../mappers/profile.mapper.js';
import { AccountSettingsService } from '../services/account.settings.service.js';
import { UsersService } from '../services/users.service.js';

@Controller('me')
export class MeController {
  constructor(private readonly users: UsersService, private readonly settings: AccountSettingsService) {}

  @Get('profile')
  @Can(RolePolicy, 'member')
  async profile(@CurrentUser() user: User): Promise<Profile> {
    const fresh = await this.users.find_by_id(user._id);
    if (!fresh) throw new NotFoundException({ code: 'account_not_found', message: 'Account not found.' });
    return to_profile(fresh);
  }

  @Patch('profile')
  @Can(RolePolicy, 'member')
  async update_profile(@CurrentUser() user: User, @Body({ schema: profile_patch_schema }) body: z.infer<typeof profile_patch_schema>): Promise<Profile> {
    return to_profile(await this.settings.rename(user._id, body.display_name));
  }

  @Post('password')
  @HttpCode(204)
  @Can(RolePolicy, 'member')
  change_password(
    @CurrentUser() user: User, @CurrentSession() session: SessionRecord,
    @Body({ schema: password_change_schema }) body: z.infer<typeof password_change_schema>,
  ): Promise<void> {
    return this.settings.change_password(user._id, session.id, body.current_password, body.new_password);
  }

  @Post('sessions/revoke-others')
  @HttpCode(204)
  @Can(RolePolicy, 'member')
  sign_out_others(@CurrentUser() user: User, @CurrentSession() session: SessionRecord): Promise<void> {
    return this.settings.sign_out_others(user._id, session.id);
  }

  @Post('author')
  @HttpCode(204)
  @Can(RolePolicy, 'member')
  async enroll(@CurrentUser() user: User, @Body({ schema: enrollment_schema }) body: z.infer<typeof enrollment_schema>): Promise<void> {
    if (!(await this.users.enroll_author(user._id, body.terms_version))) {
      throw new ConflictException({ code: 'cannot_enroll', message: 'This account cannot enroll as an author.' });
    }
  }
}
