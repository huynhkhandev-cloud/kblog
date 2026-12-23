import { mongoose_options } from '../../../platform/database/database.options.js';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { MailModule, SmtpTransport } from '@nestjs/mail';
import { AuthConfigModule } from '../../auth/config/auth.config.module.js';
import { AUTH_CONFIG } from '../../auth/config/auth.config.token.js';
import type { AuthConfig } from '../../auth/config/auth.config.js';
import { MAIL_JOB_MODEL, MailOutboxMongoRepository } from '../repositories/mail.outbox.mongo.repository.js';
import { MailOutboxRepository } from '../repositories/mail.outbox.repository.js';
import { mail_job_schema } from '../schemas/mail.job.schema.js';
import { MailSealer } from '../services/mail.sealer.js';
import { MailWorkerService } from '../services/mail.worker.service.js';
import { build_smtp_options } from '../transport/smtp.options.js';

/** Separate process: the HTTP server only enqueues, this one delivers. */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRoot(mongoose_options().uri as string, mongoose_options()),
    MongooseModule.forFeature([{ name: MAIL_JOB_MODEL, schema: mail_job_schema }]),
    AuthConfigModule,
    MailModule.forRootAsync({
      imports: [AuthConfigModule],
      inject: [AUTH_CONFIG],
      useFactory: (config: AuthConfig) => ({ transport: new SmtpTransport(build_smtp_options(config.smtp)), from: config.mail_from }),
    }),
  ],
  providers: [
    { provide: MailOutboxRepository, useClass: MailOutboxMongoRepository },
    { provide: MailSealer, inject: [AUTH_CONFIG], useFactory: (config: AuthConfig) => new MailSealer(config.mail_encryption_key) },
    MailWorkerService,
  ],
})
export class MailWorkerModule {}
