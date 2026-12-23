import { describe, expect, it } from 'vitest';
import { AuthConfigError, load_auth_config } from '../../../auth/config/auth.config.js';

const key = Buffer.alloc(32, 7).toString('base64');
const base_env = {
  NODE_ENV: 'development',
  APP_ORIGIN: 'http://localhost:5173',
  MAIL_FROM: 'Field Notes <no-reply@example.test>',
  MAIL_ENCRYPTION_KEY: key,
};

describe('load_auth_config', () => {
  it('applies local defaults for a development environment', () => {
    const config = load_auth_config(base_env);

    expect(config.app_origin).toBe('http://localhost:5173');
    expect(config.smtp.host).toBe('127.0.0.1');
    expect(config.smtp.port).toBe(1025);
    expect(config.smtp.tls_mode).toBe('none');
    expect(config.registration_open).toBe(true);
    expect(config.providers).toEqual({});
  });

  it('strips a trailing slash from the app origin', () => {
    expect(load_auth_config({ ...base_env, APP_ORIGIN: 'http://localhost:5173/' }).app_origin).toBe('http://localhost:5173');
  });

  it('rejects an app origin that carries a path', () => {
    expect(() => load_auth_config({ ...base_env, APP_ORIGIN: 'http://localhost:5173/app' })).toThrow(AuthConfigError);
  });

  it('enables a provider only when both its id and secret are present', () => {
    const config = load_auth_config({ ...base_env, GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' });

    expect(config.providers.google).toEqual({ client_id: 'id', client_secret: 'secret' });
    expect(config.providers.facebook).toBeUndefined();
  });

  it('rejects a provider configured with only one half of its credentials', () => {
    expect(() => load_auth_config({ ...base_env, FACEBOOK_APP_ID: 'id' })).toThrow(/FACEBOOK_APP_SECRET/);
  });

  it('requires an issuer for KAuth', () => {
    expect(() => load_auth_config({ ...base_env, KAUTH_CLIENT_ID: 'id', KAUTH_CLIENT_SECRET: 's' })).toThrow(/KAUTH_ISSUER/);
  });

  it('reads the KAuth issuer and trims its trailing slash', () => {
    const config = load_auth_config({
      ...base_env, KAUTH_ISSUER: 'https://auth.example.test/oidc/', KAUTH_CLIENT_ID: 'id', KAUTH_CLIENT_SECRET: 's',
    });

    expect(config.providers.kauth).toEqual({ client_id: 'id', client_secret: 's', issuer: 'https://auth.example.test/oidc' });
  });

  it('rejects SMTP credentials supplied as a username without a password', () => {
    expect(() => load_auth_config({ ...base_env, SMTP_USERNAME: 'user' })).toThrow(/SMTP_PASSWORD/);
  });

  it('refuses SMTP authentication over plaintext to a remote host', () => {
    expect(() => load_auth_config({
      ...base_env, SMTP_HOST: 'smtp.example.test', SMTP_USERNAME: 'u', SMTP_PASSWORD: 'p',
    })).toThrow(/SMTP_TLS_MODE/);
  });

  it('requires verified TLS and https in production', () => {
    const production = {
      ...base_env, NODE_ENV: 'production', APP_ORIGIN: 'https://blog.example.test',
      SMTP_HOST: 'smtp.example.test', SMTP_TLS_MODE: 'starttls_required', SMTP_USERNAME: 'u', SMTP_PASSWORD: 'p',
    };

    expect(load_auth_config(production).smtp.port).toBe(587);
    expect(() => load_auth_config({ ...production, SMTP_TLS_MODE: 'none' })).toThrow(AuthConfigError);
    expect(() => load_auth_config({ ...production, APP_ORIGIN: 'http://blog.example.test' })).toThrow(/APP_ORIGIN/);
  });

  it('uses port 465 for implicit TLS', () => {
    const config = load_auth_config({ ...base_env, SMTP_HOST: 'smtp.example.test', SMTP_TLS_MODE: 'implicit_tls' });

    expect(config.smtp.port).toBe(465);
  });

  it('rejects a mail encryption key that is not 32 bytes', () => {
    expect(() => load_auth_config({ ...base_env, MAIL_ENCRYPTION_KEY: Buffer.alloc(16).toString('base64') }))
      .toThrow(/MAIL_ENCRYPTION_KEY/);
  });

  it('never repeats a secret value in its error message', () => {
    let message = '';
    try {
      load_auth_config({ ...base_env, SMTP_USERNAME: 'user', SMTP_PASSWORD: '', GOOGLE_CLIENT_ID: 'leak-me' });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).not.toContain('leak-me');
  });

  it('decodes the mail encryption key', () => {
    expect(load_auth_config(base_env).mail_encryption_key.equals(Buffer.alloc(32, 7))).toBe(true);
  });
});
