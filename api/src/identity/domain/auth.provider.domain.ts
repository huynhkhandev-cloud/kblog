export const AUTH_PROVIDER_IDS = ['google', 'facebook', 'kauth'] as const;
export type AuthProviderId = (typeof AUTH_PROVIDER_IDS)[number];

export function is_auth_provider_id(value: unknown): value is AuthProviderId {
  return typeof value === 'string' && (AUTH_PROVIDER_IDS as readonly string[]).includes(value);
}
