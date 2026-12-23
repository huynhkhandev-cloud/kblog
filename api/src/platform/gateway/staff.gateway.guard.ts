import { CanActivate, ExecutionContext, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { Request } from 'express';

const HEADER = 'x-staff-assertion';
const MFA_METHODS = new Set(['mfa', 'otp', 'hwk', 'swk']);
const ALGORITHMS = ['RS256', 'ES256', 'EdDSA'];

interface GatewayConfig { readonly issuer: string; readonly audience: string; readonly keys: JWTVerifyGetKey }

const denied = () => new ForbiddenException({ code: 'staff_gateway_required', message: 'This route needs the staff gateway.' });

/**
 * Staff routes (`/console/*`) require a short-lived signed assertion from the staff gateway: trusted issuer,
 * console audience, expiry, a verified email equal to the signed-in account, and evidence of a second factor.
 * Without gateway configuration the guard is open in local/test and closed everywhere else.
 */
@Injectable()
export class StaffGatewayGuard implements CanActivate {
  private readonly logger = new Logger(StaffGatewayGuard.name);
  private readonly config = this.read_config();

  private read_config(): GatewayConfig | undefined {
    const { STAFF_ISSUER: issuer, STAFF_AUDIENCE: audience, STAFF_JWKS_URL: jwks } = process.env;
    if (!issuer || !audience || !jwks) return undefined;
    if (!jwks.startsWith('https://') && process.env.NODE_ENV === 'production') throw new Error('STAFF_JWKS_URL must use https in production.');
    return { issuer, audience, keys: createRemoteJWKSet(new URL(jwks), { timeoutDuration: 3000, cooldownDuration: 30_000 }) };
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user?: { email?: string } }>();
    if (!/\/console(\/|$)/.test(request.path)) return true;

    if (!this.config) {
      if (process.env.NODE_ENV === 'production') throw denied();
      return true;
    }
    const assertion = request.headers[HEADER];
    if (typeof assertion !== 'string' || assertion.length > 4096) throw denied();
    try {
      const { payload } = await jwtVerify(assertion, this.config.keys, { issuer: this.config.issuer, audience: this.config.audience, algorithms: ALGORITHMS, maxTokenAge: '10m', requiredClaims: ['exp', 'email'] });
      const amr = Array.isArray(payload.amr) ? payload.amr : [];
      const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : '';
      const account = request.user?.email?.toLowerCase();
      if (payload.email_verified !== true || !amr.some((method) => typeof method === 'string' && MFA_METHODS.has(method)) || !account || email !== account) throw denied();
      return true;
    } catch (error) {
      if (!(error instanceof ForbiddenException)) this.logger.warn(`Staff assertion rejected: ${error instanceof Error ? error.name : 'error'}`);
      throw denied();
    }
  }
}
