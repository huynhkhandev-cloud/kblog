import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthenticationModule } from '@nestjs/authentication';
import { MailModule, SmtpTransport } from '@nestjs/mail';
import { AuditModule } from '../audit/audit.module.js';
import { LoginThrottle } from './auth/services/login.throttle.js';
import { AccountsAdminController } from './users/controllers/accounts.admin.controller.js';
import { AccountsAdminService } from './users/services/accounts.admin.service.js';
import { SettingsModule } from '../settings/settings.module.js';
import { AuthConfigModule } from './auth/config/auth.config.module.js';
import { AUTH_CONFIG } from './auth/config/auth.config.token.js';
import type { AuthConfig } from './auth/config/auth.config.js';
import { AuthController } from './auth/controllers/auth.controller.js';
import { KbogEmailVerificationHandler } from './auth/handlers/email.verification.handler.js';
import { KbogPasswordResetHandler } from './auth/handlers/password.reset.handler.js';
import { SessionAuthProvider } from './auth/providers/session.auth.provider.js';
import { StorageRegistrar } from './auth/providers/storage.registrar.js';
import { CredentialsService } from './auth/services/credentials.service.js';
import { IdentitiesController } from './identities/controllers/identities.controller.js';
import { IdentitiesMongoRepository, IDENTITY_MODEL } from './identities/repositories/identities.mongo.repository.js';
import { IdentitiesRepository } from './identities/repositories/identities.repository.js';
import { identity_schema } from './identities/schemas/identity.schema.js';
import { IdentitiesService } from './identities/services/identities.service.js';
import { MAIL_JOB_MODEL, MailOutboxMongoRepository } from './mail/repositories/mail.outbox.mongo.repository.js';
import { MailOutboxRepository } from './mail/repositories/mail.outbox.repository.js';
import { mail_job_schema } from './mail/schemas/mail.job.schema.js';
import { MailOutboxService } from './mail/services/mail.outbox.service.js';
import { MailSealer } from './mail/services/mail.sealer.js';
import { build_smtp_options } from './mail/transport/smtp.options.js';
import { OidcController } from './oidc/controllers/oidc.controller.js';
import { OidcAccountPolicy } from './oidc/policies/oidc.account.policy.js';
import { build_oidc_providers } from './oidc/providers/oidc.providers.js';
import { KbogOidcAccountResolver } from './oidc/resolvers/oidc.account.resolver.js';
import { EmailTokenMongoStore, EMAIL_TOKEN_MODEL } from './stores/mongo/email.token.mongo.store.js';
import { OidcStateMongoStore, OIDC_STATE_MODEL } from './stores/mongo/oidc.state.mongo.store.js';
import { SessionMongoStore, SESSION_MODEL } from './stores/mongo/session.mongo.store.js';
import { email_token_schema } from './stores/schemas/email.token.schema.js';
import { oidc_state_schema } from './stores/schemas/oidc.state.schema.js';
import { session_schema } from './stores/schemas/session.schema.js';
import { UsersMongoRepository, USER_MODEL } from './users/repositories/users.mongo.repository.js';
import { UsersRepository } from './users/repositories/users.repository.js';
import { user_schema } from './users/schemas/user.schema.js';
import { MeController } from './users/controllers/me.controller.js';
import { RolePolicy } from './policies/role.policy.js';
import { AccountSettingsService } from './users/services/account.settings.service.js';
import { UsersService } from './users/services/users.service.js';

const DAY = 24 * 60 * 60;

@Module({
  imports: [
    AuthConfigModule,
    SettingsModule,
    AuditModule,
    MongooseModule.forFeature([
      { name: USER_MODEL, schema: user_schema }, { name: IDENTITY_MODEL, schema: identity_schema },
      { name: MAIL_JOB_MODEL, schema: mail_job_schema }, { name: SESSION_MODEL, schema: session_schema },
      { name: OIDC_STATE_MODEL, schema: oidc_state_schema }, { name: EMAIL_TOKEN_MODEL, schema: email_token_schema },
    ]),
    AuthenticationModule.forRootAsync({
      imports: [AuthConfigModule],
      inject: [AUTH_CONFIG],
      useFactory: (config: AuthConfig) => ({
        session: { absoluteTtl: `${30 * DAY}s`, idleTtl: `${7 * DAY}s`, trustedOrigins: [config.app_origin] },
        oidc: {
          callbackUrl: `${config.app_origin}/api/v1/public/auth/oidc/:provider/callback`,
          providers: build_oidc_providers(config),
          redirectAfterLogin: '/',
        },
        passwordReset: { url: `${config.app_origin}/reset-password` },
        emailVerification: { url: `${config.app_origin}/verify-email` },
      }),
    }),
    MailModule.forRootAsync({
      imports: [AuthConfigModule],
      inject: [AUTH_CONFIG],
      useFactory: (config: AuthConfig) => ({ transport: new SmtpTransport(build_smtp_options(config.smtp)), from: config.mail_from }),
    }),
  ],
  controllers: [AuthController, OidcController, IdentitiesController, MeController, AccountsAdminController],
  exports: [UsersService, MailModule],
  providers: [
    { provide: UsersRepository, useClass: UsersMongoRepository },
    { provide: IdentitiesRepository, useClass: IdentitiesMongoRepository },
    { provide: MailOutboxRepository, useClass: MailOutboxMongoRepository },
    { provide: MailSealer, inject: [AUTH_CONFIG], useFactory: (config: AuthConfig) => new MailSealer(config.mail_encryption_key) },
    SessionMongoStore, OidcStateMongoStore, EmailTokenMongoStore, StorageRegistrar,
    RolePolicy, UsersService, AccountsAdminService, LoginThrottle, IdentitiesService, CredentialsService, MailOutboxService, OidcAccountPolicy,
    AccountSettingsService, SessionAuthProvider, KbogOidcAccountResolver, KbogPasswordResetHandler, KbogEmailVerificationHandler,
  ],
})
export class IdentityModule {}
