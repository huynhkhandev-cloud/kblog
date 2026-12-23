import { BadRequestException, Controller, HttpCode, Post, Body } from '@nestjs/common';
import { EmailVerificationService, PasswordResetService, Public, SignInService } from '@nestjs/authentication';
import { to_profile, type Profile } from '../../users/mappers/profile.mapper.js';
import { UsersService } from '../../users/services/users.service.js';
import {
  email_only_schema, login_schema, password_reset_confirm_schema, register_schema, token_schema,
} from '../dto/auth.dto.js';
import { LoginThrottle } from '../services/login.throttle.js';
import { CredentialsService } from '../services/credentials.service.js';
import type { z } from 'zod';

@Controller('public/auth')
export class AuthController {
  constructor(
    private readonly credentials: CredentialsService,
    private readonly sign_in: SignInService,
    private readonly verification: EmailVerificationService,
    private readonly password_reset: PasswordResetService,
    private readonly users: UsersService,
    private readonly throttle: LoginThrottle,
  ) {}

  @Public()
  @Post('register')
  @HttpCode(202)
  async register(@Body({ schema: register_schema }) body: z.infer<typeof register_schema>): Promise<void> {
    await this.credentials.register(body);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body({ schema: login_schema }) body: z.infer<typeof login_schema>): Promise<{ user: Profile }> {
    this.throttle.consume(body.email);
    const found = await this.credentials.verify_credentials(body.email, body.password);
    await this.sign_in.signIn(found.id, { method: 'password' });
    const user = await this.users.find_by_id(found.id);
    return { user: to_profile(user!) };
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(): Promise<void> {
    await this.sign_in.signOut();
  }

  @Public()
  @Post('verify')
  @HttpCode(204)
  async confirm_email(@Body({ schema: token_schema }) body: z.infer<typeof token_schema>): Promise<void> {
    if (!(await this.verification.verify(body.token))) {
      throw new BadRequestException({ code: 'invalid_token', message: 'This link is invalid or has expired.' });
    }
  }

  /** Always 202, so the endpoint cannot be used to learn which addresses are registered. */
  @Public()
  @Post('resend')
  @HttpCode(202)
  async resend_verification(@Body({ schema: email_only_schema }) body: z.infer<typeof email_only_schema>): Promise<void> {
    const user = await this.users.find_by_email(body.email);
    if (user?.status === 'pending') await this.verification.send({ id: user._id, email: user.email });
  }

  @Public()
  @Post('forgot')
  @HttpCode(202)
  request_password_reset(@Body({ schema: email_only_schema }) body: z.infer<typeof email_only_schema>): void {
    this.password_reset.request(body.email);
  }

  @Public()
  @Post('reset')
  @HttpCode(204)
  async confirm_password_reset(
    @Body({ schema: password_reset_confirm_schema }) body: z.infer<typeof password_reset_confirm_schema>,
  ): Promise<void> {
    if (!(await this.password_reset.reset(body.token, body.password, { signIn: false }))) {
      throw new BadRequestException({ code: 'invalid_token', message: 'This link is invalid or has expired.' });
    }
  }
}
