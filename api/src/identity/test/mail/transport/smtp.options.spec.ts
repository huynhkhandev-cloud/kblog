import { describe, expect, it } from 'vitest';
import { load_auth_config } from '../../../auth/config/auth.config.js';
import { build_smtp_options } from '../../../mail/transport/smtp.options.js';

const base = {
  NODE_ENV: 'development', APP_ORIGIN: 'http://localhost:5173', MAIL_FROM: 'no-reply@example.test',
  MAIL_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
};

describe('build_smtp_options', () => {
  it('maps starttls_required with credentials', () => {
    const options = build_smtp_options(load_auth_config({
      ...base, SMTP_HOST: 'smtp.example.test', SMTP_TLS_MODE: 'starttls_required', SMTP_USERNAME: 'u', SMTP_PASSWORD: 'p',
    }).smtp);

    expect(options).toMatchObject({ host: 'smtp.example.test', port: 587, secure: false, startTls: 'required', auth: { user: 'u', pass: 'p' } });
  });

  it('maps implicit_tls to a secure connection', () => {
    const options = build_smtp_options(load_auth_config({ ...base, SMTP_HOST: 'smtp.example.test', SMTP_TLS_MODE: 'implicit_tls' }).smtp);

    expect(options).toMatchObject({ port: 465, secure: true });
    expect(options.auth).toBeUndefined();
  });

  it('maps the Cloudflare Email Sending setup used by Ktask', () => {
    const options = build_smtp_options(load_auth_config({
      ...base, MAIL_FROM: 'no-reply@kbog.example', SMTP_HOST: 'smtp.mx.cloudflare.net', SMTP_PORT: '465',
      SMTP_TLS_MODE: 'implicit_tls', SMTP_USERNAME: 'api_token', SMTP_PASSWORD: 'token-value',
    }).smtp);

    expect(options).toEqual({
      host: 'smtp.mx.cloudflare.net', port: 465, secure: true, startTls: 'never', auth: { user: 'api_token', pass: 'token-value' },
    });
  });

  it('maps a local catcher with no TLS and no auth', () => {
    const options = build_smtp_options(load_auth_config(base).smtp);

    expect(options).toMatchObject({ host: '127.0.0.1', port: 1025, secure: false, startTls: 'never' });
    expect(options.auth).toBeUndefined();
  });
});
