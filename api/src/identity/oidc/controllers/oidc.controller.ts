import { Controller, Get, Inject, NotFoundException, Param, Query, Req, Res } from '@nestjs/common';
import { OidcService, Public, type OidcRedirect } from '@nestjs/authentication';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { AUTH_CONFIG } from '../../auth/config/auth.config.token.js';
import type { AuthConfig } from '../../auth/config/auth.config.js';
import { AUTH_PROVIDER_IDS, type AuthProviderId } from '../../domain/auth.provider.domain.js';

const provider_schema = z.enum(AUTH_PROVIDER_IDS);

function send(response: Response, redirect: OidcRedirect): void {
  for (const cookie of redirect.cookies) response.append('Set-Cookie', cookie);
  response.redirect(302, redirect.url);
}

@Controller('public/auth/oidc')
export class OidcController {
  constructor(private readonly oidc: OidcService, @Inject(AUTH_CONFIG) private readonly config: AuthConfig) {}

  /** The providers that have credentials, so the sign-in page only enables buttons that work. */
  @Public()
  @Get()
  available(): { providers: AuthProviderId[] } {
    return { providers: AUTH_PROVIDER_IDS.filter((id) => Boolean(this.config.providers[id])) };
  }

  /** `?link=true` links the provider to the signed-in account instead of signing in. */
  @Public()
  @Get(':provider')
  async start(
    @Param('provider') raw: string, @Query('link') link: string | undefined, @Query('redirect_to') redirect_to: string | undefined,
    @Req() request: Request, @Res() response: Response,
  ): Promise<void> {
    send(response, await this.oidc.start(this.provider(raw), { link: link === 'true', redirectTo: redirect_to, request }));
  }

  @Public()
  @Get(':provider/callback')
  async callback(
    @Param('provider') raw: string, @Query() query: Record<string, unknown>, @Req() request: Request, @Res() response: Response,
  ): Promise<void> {
    send(response, await this.oidc.finish(this.provider(raw), query, { request }));
  }

  private provider(raw: string): string {
    const parsed = provider_schema.safeParse(raw);
    if (!parsed.success) throw new NotFoundException({ code: 'unknown_provider', message: 'Unknown sign-in provider.' });
    return parsed.data;
  }
}
