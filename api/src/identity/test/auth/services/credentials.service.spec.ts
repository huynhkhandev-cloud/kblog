import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PasswordHasher } from '@nestjs/authentication';
import { CredentialsService } from '../../../auth/services/credentials.service.js';
import { load_auth_config } from '../../../auth/config/auth.config.js';
import { UsersService } from '../../../users/services/users.service.js';
import { InMemoryUsersRepository } from '../../support/in.memory.users.repository.js';

const env = {
  NODE_ENV: 'development', APP_ORIGIN: 'http://localhost:5173', MAIL_FROM: 'no-reply@example.test',
  MAIL_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
};
const code = (error: unknown) => (error as { getResponse(): { code: string } }).getResponse().code;
const status = (error: unknown) => (error as { getStatus(): number }).getStatus();
async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try { await promise; } catch (error) { return error; }
  throw new Error('expected a rejection');
}

describe('CredentialsService', () => {
  let repo: InMemoryUsersRepository;
  let send: ReturnType<typeof vi.fn>;
  let hasher: PasswordHasher;
  const build = (overrides: Record<string, string> = {}) =>
    new CredentialsService(new UsersService(repo), hasher, { send } as never, load_auth_config({ ...env, ...overrides }), { get: async () => ({ registration_open: true }) } as never);
  beforeEach(() => {
    repo = new InMemoryUsersRepository();
    send = vi.fn(async () => ({ expiresAt: new Date() }));
    hasher = new PasswordHasher({ logN: 10 });
  });

  it('registers a pending reader, hashes the password and sends a verification link', async () => {
    await build().register({ email: 'Lin@Example.org', password: 'correct horse battery', display_name: 'Lin', handle: 'lin' });

    const user = await repo.find_by_email('lin@example.org');
    expect(user).toMatchObject({ status: 'pending', role: 'reader', display_name: 'Lin', handle: 'lin' });
    expect(user!.password_hash).toBeDefined();
    expect(user!.password_hash).not.toContain('correct horse');
    expect(send).toHaveBeenCalledWith({ id: user!._id, email: 'lin@example.org' });
  });

  it('answers the same for a taken address and sends nothing (no account enumeration)', async () => {
    const service = build();
    await service.register({ email: 'lin@example.org', password: 'correct horse battery', display_name: 'Lin', handle: 'lin' });
    send.mockClear();

    await expect(service.register({ email: 'LIN@example.org', password: 'another long password', display_name: 'X', handle: 'x_user' })).resolves.toBeUndefined();

    expect(send).not.toHaveBeenCalled();
    expect((await repo.find_by_email('lin@example.org'))!.display_name).toBe('Lin');
  });

  it('refuses registration when it is closed', async () => {
    const error = await rejection(build({ REGISTRATION_OPEN: 'false' })
      .register({ email: 'lin@example.org', password: 'correct horse battery', display_name: 'Lin', handle: 'lin' }));

    expect([status(error), code(error)]).toEqual([403, 'registration_closed']);
  });

  describe('verify_credentials', () => {
    async function seed(service: CredentialsService, active = true): Promise<string> {
      await service.register({ email: 'lin@example.org', password: 'correct horse battery', display_name: 'Lin', handle: 'lin' });
      const user = (await repo.find_by_email('lin@example.org'))!;
      if (active) await new UsersService(repo).mark_verified(user._id, user.email);
      return user._id;
    }

    it('returns the user id for the right password', async () => {
      const service = build();
      const id = await seed(service);

      expect(await service.verify_credentials('LIN@example.org', 'correct horse battery')).toEqual({ id });
    });

    it.each([['a wrong password', 'lin@example.org', 'wrong password 123'], ['an unknown email', 'nobody@example.org', 'correct horse battery']])(
      'answers 401 invalid_credentials for %s', async (_label, email, password) => {
        const service = build();
        await seed(service);

        const error = await rejection(service.verify_credentials(email, password));

        expect([status(error), code(error)]).toEqual([401, 'invalid_credentials']);
      });

    it('checks the hash even when the account does not exist', async () => {
      const verify = vi.spyOn(hasher, 'verify');

      await rejection(build().verify_credentials('nobody@example.org', 'whatever password'));

      expect(verify).toHaveBeenCalledWith('whatever password', undefined);
    });

    it('asks an unverified account to confirm its address, only after the password matched', async () => {
      const service = build();
      await seed(service, false);

      expect(code(await rejection(service.verify_credentials('lin@example.org', 'correct horse battery')))).toBe('email_unverified');
      expect(code(await rejection(service.verify_credentials('lin@example.org', 'wrong password 123')))).toBe('invalid_credentials');
    });

    it('refuses a suspended account only after the password matched', async () => {
      const service = build();
      const id = await seed(service);
      await repo.update(id, { status: 'suspended' });

      expect(code(await rejection(service.verify_credentials('lin@example.org', 'correct horse battery')))).toBe('account_unavailable');
      expect(code(await rejection(service.verify_credentials('lin@example.org', 'wrong password 123')))).toBe('invalid_credentials');
    });

    it('does not let a social-only account sign in with a password', async () => {
      await new UsersService(repo).create_provider_user({ email: 'lin@example.org', display_name: 'Lin' });

      const error = await rejection(build().verify_credentials('lin@example.org', 'correct horse battery'));

      expect(code(error)).toBe('invalid_credentials');
    });
  });
});
