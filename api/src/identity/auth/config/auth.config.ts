export type SmtpTlsMode = 'none' | 'starttls_required' | 'implicit_tls';

export interface ProviderCredentials {
  readonly client_id: string;
  readonly client_secret: string;
}

export interface KauthCredentials extends ProviderCredentials {
  readonly issuer: string;
}

export interface SmtpConfig {
  readonly host: string;
  readonly port: number;
  readonly tls_mode: SmtpTlsMode;
  readonly username: string;
  readonly password: string;
}

export interface AuthConfig {
  readonly is_production: boolean;
  readonly app_origin: string;
  readonly registration_open: boolean;
  readonly mail_from: string;
  readonly mail_encryption_key: Buffer;
  readonly smtp: SmtpConfig;
  readonly providers: {
    readonly google?: ProviderCredentials;
    readonly facebook?: ProviderCredentials;
    readonly kauth?: KauthCredentials;
  };
}

export type AuthEnv = Readonly<Record<string, string | undefined>>;

/** Messages name variables only. They never include a configured value. */
export class AuthConfigError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`Invalid authentication configuration: ${problems.join('; ')}`);
    this.name = 'AuthConfigError';
  }
}

const TLS_MODES: readonly SmtpTlsMode[] = ['none', 'starttls_required', 'implicit_tls'];
const LOOPBACK_HOSTS = new Set(['127.0.0.1', '::1', 'localhost']);

function read(env: AuthEnv, name: string): string {
  return (env[name] ?? '').trim();
}

function parse_app_origin(raw: string, is_production: boolean, problems: string[]): string {
  const url = URL.parse(raw);
  const is_origin = url !== null && (url.protocol === 'http:' || url.protocol === 'https:')
    && url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password;
  if (!is_origin) {
    problems.push('APP_ORIGIN must be an http(s) origin without a path');
    return '';
  }
  if (is_production && url.protocol !== 'https:') problems.push('APP_ORIGIN must use https in production');
  return url.origin;
}

function parse_encryption_key(raw: string, problems: string[]): Buffer {
  const key = Buffer.from(raw, 'base64');
  if (key.length !== 32) {
    problems.push('MAIL_ENCRYPTION_KEY must be 32 bytes encoded as base64');
    return Buffer.alloc(0);
  }
  return key;
}

function parse_smtp(env: AuthEnv, is_production: boolean, problems: string[]): SmtpConfig {
  const host = read(env, 'SMTP_HOST') || '127.0.0.1';
  const mode = read(env, 'SMTP_TLS_MODE') || 'none';
  const username = read(env, 'SMTP_USERNAME');
  const password = env.SMTP_PASSWORD ?? '';
  const tls_mode = (TLS_MODES as readonly string[]).includes(mode) ? (mode as SmtpTlsMode) : 'none';
  if (tls_mode !== mode) problems.push('SMTP_TLS_MODE must be none, starttls_required or implicit_tls');
  if (/[\s/:@]/.test(host.replace(/^\[|\]$/g, '').replace(/:/g, ''))) problems.push('SMTP_HOST must be a bare host name or address');
  if (Boolean(username) !== Boolean(password)) problems.push('SMTP_USERNAME and SMTP_PASSWORD must be supplied together');
  if (is_production && tls_mode === 'none') problems.push('SMTP_TLS_MODE must verify TLS in production');
  if (username && tls_mode === 'none' && !LOOPBACK_HOSTS.has(host.toLowerCase())) {
    problems.push('SMTP_TLS_MODE must be starttls_required or implicit_tls for authenticated remote SMTP');
  }
  const default_port = tls_mode === 'implicit_tls' ? 465 : tls_mode === 'starttls_required' ? 587 : 1025;
  const port = read(env, 'SMTP_PORT') ? Number(read(env, 'SMTP_PORT')) : default_port;
  if (!Number.isInteger(port) || port < 1 || port > 65535) problems.push('SMTP_PORT must be an integer from 1 to 65535');
  return { host, port: Number.isInteger(port) ? port : default_port, tls_mode, username, password };
}

function parse_credentials(env: AuthEnv, id_name: string, secret_name: string, problems: string[]): ProviderCredentials | undefined {
  const client_id = read(env, id_name);
  const client_secret = read(env, secret_name);
  if (!client_id && !client_secret) return undefined;
  if (!client_id) problems.push(`${id_name} is required when ${secret_name} is set`);
  if (!client_secret) problems.push(`${secret_name} is required when ${id_name} is set`);
  return client_id && client_secret ? { client_id, client_secret } : undefined;
}

function parse_kauth(env: AuthEnv, is_production: boolean, problems: string[]): KauthCredentials | undefined {
  const credentials = parse_credentials(env, 'KAUTH_CLIENT_ID', 'KAUTH_CLIENT_SECRET', problems);
  const raw_issuer = read(env, 'KAUTH_ISSUER');
  if (!credentials) {
    if (raw_issuer) problems.push('KAUTH_CLIENT_ID and KAUTH_CLIENT_SECRET are required when KAUTH_ISSUER is set');
    return undefined;
  }
  const url = URL.parse(raw_issuer);
  if (!url || (url.protocol !== 'https:' && !(url.protocol === 'http:' && !is_production)) || url.search || url.hash) {
    problems.push('KAUTH_ISSUER must be an https URL (http only outside production)');
    return undefined;
  }
  return { ...credentials, issuer: url.href.replace(/\/+$/, '') };
}

export function load_auth_config(env: AuthEnv): AuthConfig {
  const problems: string[] = [];
  const is_production = read(env, 'NODE_ENV') === 'production';
  const app_origin = parse_app_origin(read(env, 'APP_ORIGIN'), is_production, problems);
  const mail_from = read(env, 'MAIL_FROM');
  if (mail_from.length < 3 || /[\r\n]/.test(mail_from)) problems.push('MAIL_FROM must be one mailbox');
  const mail_encryption_key = parse_encryption_key(read(env, 'MAIL_ENCRYPTION_KEY'), problems);
  const smtp = parse_smtp(env, is_production, problems);
  const google = parse_credentials(env, 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', problems);
  const facebook = parse_credentials(env, 'FACEBOOK_APP_ID', 'FACEBOOK_APP_SECRET', problems);
  const kauth = parse_kauth(env, is_production, problems);
  if (problems.length > 0) throw new AuthConfigError(problems);
  return {
    is_production, app_origin, mail_from, mail_encryption_key, smtp,
    registration_open: read(env, 'REGISTRATION_OPEN') !== 'false',
    providers: { ...(google && { google }), ...(facebook && { facebook }), ...(kauth && { kauth }) },
  };
}
