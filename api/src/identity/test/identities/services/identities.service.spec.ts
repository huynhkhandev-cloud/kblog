import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IdentitiesService } from '../../../identities/services/identities.service.js';
import { UsersService } from '../../../users/services/users.service.js';
import { InMemoryIdentitiesRepository } from '../../support/in.memory.identities.repository.js';
import { InMemoryUsersRepository } from '../../support/in.memory.users.repository.js';

const code = (error: unknown) => (error as { getResponse(): { code: string } }).getResponse().code;
const status = (error: unknown) => (error as { getStatus(): number }).getStatus();
async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try { await promise; } catch (error) { return error; }
  throw new Error('expected a rejection');
}

describe('IdentitiesService', () => {
  let users: UsersService;
  let identities: InMemoryIdentitiesRepository;
  let notify: ReturnType<typeof vi.fn>;
  let service: IdentitiesService;
  beforeEach(() => {
    users = new UsersService(new InMemoryUsersRepository());
    identities = new InMemoryIdentitiesRepository();
    notify = vi.fn(async () => undefined);
    service = new IdentitiesService(users, identities, { notify } as never);
  });

  async function link(user_id: string, provider: 'google' | 'facebook' | 'kauth'): Promise<void> {
    await identities.create({ _id: `${user_id}-${provider}`, user_id, provider, subject: `${provider}-1`, created_at: new Date() });
  }

  it('lists linked providers and whether a password is set', async () => {
    const user = await users.create_pending_user({ email: 'a@example.org', display_name: 'A', password_hash: 'h' });
    await link(user._id, 'google');

    expect(await service.list(user._id)).toEqual({ has_password: true, providers: [expect.objectContaining({ provider: 'google' })] });
  });

  it('never exposes provider subjects in the listing', async () => {
    const user = await users.create_provider_user({ email: 'a@example.org', display_name: 'A' });
    await link(user._id, 'kauth');

    const { providers } = await service.list(user._id);

    expect(Object.keys(providers[0]!).sort()).toEqual(['created_at', 'display_name', 'email', 'provider'].filter((key) => key in providers[0]!));
    expect(JSON.stringify(providers)).not.toContain('kauth-1');
  });

  it('unlinks a provider when another sign-in method remains, and tells the owner', async () => {
    const user = await users.create_pending_user({ email: 'a@example.org', display_name: 'A', password_hash: 'h' });
    await link(user._id, 'google');

    await service.unlink(user._id, 'google');

    expect(await identities.list_by_user(user._id)).toEqual([]);
    expect(notify).toHaveBeenCalledOnce();
    expect(notify.mock.calls[0]![0]).toBe('a@example.org');
  });

  it('unlinks one of two providers on a social-only account', async () => {
    const user = await users.create_provider_user({ email: 'a@example.org', display_name: 'A' });
    await link(user._id, 'google');
    await link(user._id, 'facebook');

    await service.unlink(user._id, 'facebook');

    expect((await identities.list_by_user(user._id)).map((row) => row.provider)).toEqual(['google']);
  });

  it('refuses to remove the last way to sign in', async () => {
    const user = await users.create_provider_user({ email: 'a@example.org', display_name: 'A' });
    await link(user._id, 'google');

    const error = await rejection(service.unlink(user._id, 'google'));

    expect([status(error), code(error)]).toEqual([409, 'last_login_method']);
    expect(await identities.list_by_user(user._id)).toHaveLength(1);
    expect(notify).not.toHaveBeenCalled();
  });

  it('answers 404 for a provider that is not linked', async () => {
    const user = await users.create_pending_user({ email: 'a@example.org', display_name: 'A', password_hash: 'h' });

    expect(status(await rejection(service.unlink(user._id, 'google')))).toBe(404);
  });

  it('answers 404 for an unknown account', async () => {
    expect(status(await rejection(service.unlink('missing', 'google')))).toBe(404);
  });
});
