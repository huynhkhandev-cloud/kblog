import { Module } from '@nestjs/common';
import { AUTH_CONFIG } from './auth.config.token.js';
import { load_auth_config } from './auth.config.js';

/** Validates the environment once, at startup, and shares the result. A bad setting stops the boot. */
@Module({
  providers: [{ provide: AUTH_CONFIG, useFactory: () => load_auth_config(process.env) }],
  exports: [AUTH_CONFIG],
})
export class AuthConfigModule {}
