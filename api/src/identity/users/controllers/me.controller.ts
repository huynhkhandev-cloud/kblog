import { Body, ConflictException, Controller, Get, HttpCode, NotFoundException, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { z } from 'zod';
import { enrollment_schema } from '../../auth/dto/auth.dto.js';
import type { User } from '../../domain/user.domain.js';
import { RolePolicy } from '../../policies/role.policy.js';
import { to_profile, type Profile } from '../mappers/profile.mapper.js';
import { UsersService } from '../services/users.service.js';

@Controller('me')
export class MeController {
  constructor(private readonly users: UsersService) {}

  @Get('profile')
  @Can(RolePolicy, 'member')
  async profile(@CurrentUser() user: User): Promise<Profile> {
    const fresh = await this.users.find_by_id(user._id);
    if (!fresh) throw new NotFoundException({ code: 'account_not_found', message: 'Account not found.' });
    return to_profile(fresh);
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
