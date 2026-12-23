import { google, type OidcProfile, type OidcProviderConfig } from '@nestjs/authentication';
import type { AuthConfig } from '../../auth/config/auth.config.js';

/** Meta retires Graph versions after about two years: review this pin at each release. */
export const FACEBOOK_GRAPH_VERSION = 'v25.0';

function facebook_provider(client_id: string, client_secret: string): OidcProviderConfig {
  const graph = `https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}`;
  return {
    kind: 'oauth2', clientId: client_id, clientSecret: client_secret, scopes: ['public_profile', 'email'],
    authorizationEndpoint: `https://www.facebook.com/${FACEBOOK_GRAPH_VERSION}/dialog/oauth`,
    tokenEndpoint: `${graph}/oauth/access_token`,
    userinfoEndpoint: `${graph}/me?fields=id,name,email`,
    tokenEndpointAuthMethod: 'client_secret_post',
    async profile(userinfo: Record<string, unknown>): Promise<OidcProfile> {
      const subject = typeof userinfo.id === 'string' || typeof userinfo.id === 'number' ? String(userinfo.id) : '';
      if (!subject) throw new Error('Facebook returned no id');
      // Facebook only returns an address it has confirmed, so its presence is the verification.
      const email = typeof userinfo.email === 'string' && userinfo.email.includes('@') ? userinfo.email : undefined;
      return {
        provider: 'facebook', subject, emailVerified: email !== undefined, claims: userinfo,
        ...(email && { email }), ...(typeof userinfo.name === 'string' && { name: userinfo.name }),
      };
    },
  };
}

/** The `oidc.providers` map for `AuthenticationModule`: one entry per configured provider. */
export function build_oidc_providers(config: AuthConfig): Record<string, OidcProviderConfig> {
  const { google: google_credentials, facebook, kauth } = config.providers;
  return {
    ...(google_credentials && {
      google: google({ clientId: google_credentials.client_id, clientSecret: google_credentials.client_secret }),
    }),
    ...(facebook && { facebook: facebook_provider(facebook.client_id, facebook.client_secret) }),
    ...(kauth && {
      kauth: {
        issuer: kauth.issuer, clientId: kauth.client_id, clientSecret: kauth.client_secret,
        scopes: ['openid', 'email', 'profile'], tokenEndpointAuthMethod: 'client_secret_basic',
      } satisfies OidcProviderConfig,
    }),
  };
}
