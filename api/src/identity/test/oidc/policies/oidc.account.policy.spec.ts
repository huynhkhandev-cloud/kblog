import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OidcProfile } from '@nestjs/authentication';
import { load_auth_config, type AuthConfig } from '../../../auth/config/auth.config.js';
import { IdentitiesRepository } from '../../../identities/repositories/identities.repository.js';
import { InMemoryIdentitiesRepository } from '../../support/in.memory.identities.repository.js';
import { InMemoryUsersRepository } from '../../support/in.memory.users.repository.js';
import { UsersService } from '../../../users/services/users.service.js';
import { OidcAccountPolicy } from '../../../oidc/policies/oidc.account.policy.js';

const env = {
  NODE_ENV: 'development', APP_ORIGIN: 'http://localhost:5173', MAIL_FROM: 'no-reply@example.test',
  MAIL_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
};

function profile(overrides: Partial<OidcProfile> = {}): OidcProfile {
  return {
    provider: 'google', subject: 'g-1', email: 'lin@example.org', emailVerified: true, name: 'Lin', claims: {}, ...overrides,
  };
}

const open_settings = { get: async () => ({ registration_open: true }) } as never;

interface Fixture {
  policy: OidcAccountPolicy;
  users: InMemoryUsersRepository;
  identities: IdentitiesRepository;
  notify: ReturnType<typeof vi.fn>;
}

function build(config: AuthConfig = load_auth_config(env)): Fixture {
  const users = new InMemoryUsersRepository();
  const identities = new InMemoryIdentitiesRepository();
  const notify = vi.fn(async () => undefined);
  const policy = new OidcAccountPolicy(new UsersService(users), identities, { notify } as never, config, open_settings);
  return { policy, users, identities, notify };
}

const status = (error: unknown) => (error as { getStatus(): number }).getStatus();
const code = (error: unknown) => ((error as { getResponse(): { code: string } }).getResponse()).code;

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try { await promise; } catch (error) { return error; }
  throw new Error('expected a rejection');
}

describe('OidcAccountPolicy sign-in', () => {
  let fx: Fixture;
  beforeEach(() => { fx = build(); });

  it('creates an active, verified reader without a password for a first provider sign-in', async () => {
    const result = await fx.policy.resolve(profile(), {});

    const user = await fx.users.find_by_id(result!.id);
    expect(user).toMatchObject({ email: 'lin@example.org', role: 'reader', status: 'active', display_name: 'Lin' });
    expect(user?.verified_at).toBeInstanceOf(Date);
    expect(user?.password_hash).toBeUndefined();
    expect(await fx.identities.find_by_subject('google', 'g-1')).toMatchObject({ user_id: result!.id });
  });

  it('derives a unique lowercase handle from the email address', async () => {
    const first = await fx.policy.resolve(profile({ subject: 'a', email: 'Lin.Tran+x@example.org' }), {});
    const second = await fx.policy.resolve(profile({ subject: 'b', email: 'lin.tran@other.example.org' }), {});

    const handles = [(await fx.users.find_by_id(first!.id))!.handle, (await fx.users.find_by_id(second!.id))!.handle];
    expect(handles[0]).toBe('lin_tran_x');
    expect(handles[1]).toMatch(/^lin_tran/);
    expect(new Set(handles).size).toBe(2);
    for (const handle of handles) expect(handle).toMatch(/^[a-z0-9_]{3,30}$/);
  });

  it('signs a returning identity into the same account', async () => {
    const first = await fx.policy.resolve(profile(), {});
    const again = await fx.policy.resolve(profile({ email: 'changed@example.org' }), {});

    expect(again).toEqual(first);
  });

  it('refuses a suspended account', async () => {
    const first = await fx.policy.resolve(profile(), {});
    await fx.users.update(first!.id, { status: 'suspended' });

    const error = await rejection(fx.policy.resolve(profile(), {}));

    expect([status(error), code(error)]).toEqual([403, 'account_unavailable']);
  });

  it.each([
    ['unverified', { emailVerified: false }],
    ['missing', { email: undefined }],
  ])('refuses sign-up when the provider email is %s', async (_label, patch) => {
    const error = await rejection(fx.policy.resolve(profile(patch), {}));

    expect([status(error), code(error)]).toEqual([401, 'provider_email_unverified']);
    expect(await fx.identities.find_by_subject('google', 'g-1')).toBeNull();
  });

  it('never merges into an existing local account with the same email', async () => {
    await fx.users.create({
      _id: '0193a5c0-7b3e-7c1a-8f2d-4e6b9a1c3d5f', email: 'lin@example.org', handle: 'lin', display_name: 'Lin', password_hash: 'h',
      role: 'reader', status: 'active', verified_at: new Date(), follow_count: 0, auth_version: 1, version: 1,
      created_at: new Date(), updated_at: new Date(),
    });

    const error = await rejection(fx.policy.resolve(profile(), {}));

    expect([status(error), code(error)]).toEqual([409, 'account_link_required']);
    expect(await fx.identities.find_by_subject('google', 'g-1')).toBeNull();
  });

  it('closes sign-up but still admits an already linked identity', async () => {
    const open = build();
    const linked = await open.policy.resolve(profile(), {});
    const closed = new OidcAccountPolicy(new UsersService(open.users), open.identities, { notify: open.notify } as never,
      load_auth_config({ ...env, REGISTRATION_OPEN: 'false' }), open_settings);

    expect(await closed.resolve(profile(), {})).toEqual(linked);
    const error = await rejection(closed.resolve(profile({ subject: 'new', email: 'x@example.org' }), {}));
    expect([status(error), code(error)]).toEqual([403, 'registration_closed']);
  });

  it('returns null for a provider the application does not know', async () => {
    expect(await fx.policy.resolve(profile({ provider: 'github' }), {})).toBeNull();
  });
});

describe('OidcAccountPolicy linking', () => {
  let fx: Fixture;
  let owner_id: string;
  beforeEach(async () => {
    fx = build();
    owner_id = (await fx.policy.resolve(profile({ provider: 'kauth', subject: 'k-1' }), {}))!.id;
    fx.notify.mockClear();
  });

  it('links a new provider to the signed-in account and tells its owner', async () => {
    const result = await fx.policy.resolve(profile({ email: undefined, emailVerified: false }), { linkTo: { id: owner_id } });

    expect(result).toEqual({ id: owner_id });
    expect(await fx.identities.find_by_subject('google', 'g-1')).toMatchObject({ user_id: owner_id });
    expect(fx.notify).toHaveBeenCalledOnce();
    expect(fx.notify.mock.calls[0]![0]).toBe('lin@example.org');
  });

  it('is idempotent for an identity the account already owns', async () => {
    await fx.policy.resolve(profile(), { linkTo: { id: owner_id } });
    fx.notify.mockClear();

    expect(await fx.policy.resolve(profile(), { linkTo: { id: owner_id } })).toEqual({ id: owner_id });
    expect(fx.notify).not.toHaveBeenCalled();
  });

  it('refuses an identity that belongs to another account', async () => {
    const other = await fx.policy.resolve(profile({ subject: 'g-9', email: 'other@example.org' }), {});

    const error = await rejection(fx.policy.resolve(profile({ subject: 'g-9' }), { linkTo: { id: owner_id } }));

    expect([status(error), code(error)]).toEqual([409, 'identity_already_linked']);
    expect(other).not.toEqual({ id: owner_id });
  });

  it('refuses a second account of a provider that is already linked', async () => {
    await fx.policy.resolve(profile(), { linkTo: { id: owner_id } });

    const error = await rejection(fx.policy.resolve(profile({ subject: 'g-2' }), { linkTo: { id: owner_id } }));

    expect([status(error), code(error)]).toEqual([409, 'provider_already_linked']);
  });

  it('refuses to link into a suspended account', async () => {
    await fx.users.update(owner_id, { status: 'suspended' });

    expect(await fx.policy.resolve(profile(), { linkTo: { id: owner_id } })).toBeNull();
  });
});
