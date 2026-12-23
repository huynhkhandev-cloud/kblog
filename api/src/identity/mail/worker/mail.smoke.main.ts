import { existsSync } from 'node:fs';
import { Mailer, MailModule, SmtpTransport } from '@nestjs/mail';
import { NestFactory } from '@nestjs/core';
import { Module } from '@nestjs/common';
import { build_smtp_options } from '../transport/smtp.options.js';
import { load_auth_config } from '../../auth/config/auth.config.js';

/** `npm run mail:smoke -- you@example.com` sends one real test mail with the settings in `.env`. */
const recipient = process.argv[2];
if (!recipient?.includes('@')) throw new Error('Usage: npm run mail:smoke -- recipient@example.com');
if (!existsSync('.env')) throw new Error('api/.env not found. Copy .env.example to .env and fill in the SMTP and MAIL_* values.');
process.loadEnvFile('.env');
const config = load_auth_config(process.env);

@Module({
  imports: [MailModule.forRoot({ transport: new SmtpTransport(build_smtp_options(config.smtp)), from: config.mail_from })],
})
class SmokeModule {}

const app = await NestFactory.createApplicationContext(SmokeModule, { logger: ['error'] });
try {
  const result = await app.get(Mailer).send({ to: recipient, subject: 'kbog mail check', text: 'If you can read this, kbog can send mail.' });
  process.stdout.write(`Sent via ${config.smtp.host}:${config.smtp.port} (accepted: ${result.accepted.length})\n`);
} finally {
  await app.close();
}
