import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry, OidcAccountResolver, type OAuthTokens, type OidcProfile, type OidcResolveContext,
} from '@nestjs/authentication';
import { OidcAccountPolicy, type ResolvedUser } from '../policies/oidc.account.policy.js';

/** Adapter that plugs `OidcAccountPolicy` into the authentication package. */
@Injectable()
export class KbogOidcAccountResolver extends OidcAccountResolver {
  constructor(private readonly policy: OidcAccountPolicy, registry: AuthenticationRegistry) {
    super();
    registry.registerHandler('oidc', this);
  }

  resolveUser(profile: OidcProfile, _tokens: OAuthTokens, context: OidcResolveContext): Promise<ResolvedUser | null> {
    return this.policy.resolve(profile, context);
  }
}
