import type { SmtpTransportOptions } from '@nestjs/mail';
import type { AuthConfig } from '../../auth/config/auth.config.js';

/** Any SMTP relay works here, including Cloudflare's or a provider's: only host, port, TLS mode and credentials change. */
export function build_smtp_options(smtp: AuthConfig['smtp']): SmtpTransportOptions {
  return {
    host: smtp.host, port: smtp.port,
    secure: smtp.tls_mode === 'implicit_tls',
    startTls: smtp.tls_mode === 'starttls_required' ? 'required' : 'never',
    ...(smtp.username && smtp.password && { auth: { user: smtp.username, pass: smtp.password } }),
  };
}
