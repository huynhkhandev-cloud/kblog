import { describe, expect, it } from 'vitest';
import { load_auth_config } from '../../../auth/config/auth.config.js';
import { build_oidc_providers, FACEBOOK_GRAPH_VERSION } from '../../../oidc/providers/oidc.providers.js';

const env = {
  NODE_ENV: 'development', APP_ORIGIN: 'http://localhost:5173', MAIL_FROM: 'no-reply@example.test',
  MAIL_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
  GOOGLE_CLIENT_ID: 'g-id', GOOGLE_CLIENT_SECRET: 'g-secret',
  FACEBOOK_APP_ID: 'f-id', FACEBOOK_APP_SECRET: 'f-secret',
  KAUTH_ISSUER: 'https://auth.example.test/oidc', KAUTH_CLIENT_ID: 'k-id', KAUTH_CLIENT_SECRET: 'k-secret',
};

describe('build_oidc_providers', () => {
  it('registers only the providers that are configured', () => {
    expect(Object.keys(build_oidc_providers(load_auth_config({ ...env, FACEBOOK_APP_ID: '', FACEBOOK_APP_SECRET: '' }))).sort())
      .toEqual(['google', 'kauth']);
    expect(build_oidc_providers(load_auth_config({
      NODE_ENV: 'development', APP_ORIGIN: env.APP_ORIGIN, MAIL_FROM: env.MAIL_FROM, MAIL_ENCRYPTION_KEY: env.MAIL_ENCRYPTION_KEY,
    }))).toEqual({});
  });

  it('configures Google through the package preset', () => {
    const { google } = build_oidc_providers(load_auth_config(env));

    expect(google).toMatchObject({ clientId: 'g-id', clientSecret: 'g-secret' });
    expect(google?.issuer).toBe('https://accounts.google.com');
  });

  it('configures KAuth as an OpenID Connect issuer with the standard scopes', () => {
    const { kauth } = build_oidc_providers(load_auth_config(env));

    expect(kauth).toMatchObject({
      issuer: 'https://auth.example.test/oidc', clientId: 'k-id', clientSecret: 'k-secret', scopes: ['openid', 'email', 'profile'],
    });
  });

  it('configures Facebook as OAuth 2.0 against the pinned Graph version', () => {
    const { facebook } = build_oidc_providers(load_auth_config(env));

    expect(facebook).toMatchObject({
      kind: 'oauth2', clientId: 'f-id', clientSecret: 'f-secret', scopes: ['public_profile', 'email'],
      authorizationEndpoint: `https://www.facebook.com/${FACEBOOK_GRAPH_VERSION}/dialog/oauth`,
      tokenEndpoint: `https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/oauth/access_token`,
      userinfoEndpoint: `https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/me?fields=id,name,email`,
    });
  });

  it('maps a Facebook profile that has an email to a verified identity', async () => {
    const { facebook } = build_oidc_providers(load_auth_config(env));
    const context = { provider: 'facebook', tokens: { accessToken: 't' }, fetchJson: async () => ({}) };

    expect(await facebook!.profile!({ id: '77', name: 'Lin', email: 'lin@example.org' }, context)).toMatchObject({
      provider: 'facebook', subject: '77', email: 'lin@example.org', emailVerified: true, name: 'Lin',
    });
  });

  it('never marks a Facebook profile without an email as verified', async () => {
    const { facebook } = build_oidc_providers(load_auth_config(env));
    const context = { provider: 'facebook', tokens: { accessToken: 't' }, fetchJson: async () => ({}) };

    const profile = await facebook!.profile!({ id: 77, name: 'Lin' }, context);

    expect(profile).toMatchObject({ subject: '77', emailVerified: false });
    expect(profile.email).toBeUndefined();
  });

  it('rejects a Facebook response without an id', async () => {
    const { facebook } = build_oidc_providers(load_auth_config(env));
    const context = { provider: 'facebook', tokens: { accessToken: 't' }, fetchJson: async () => ({}) };

    await expect(facebook!.profile!({ name: 'Lin' }, context)).rejects.toThrow(/id/);
  });
});
