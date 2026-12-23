import type { INestApplication } from '@nestjs/common';
import { Global, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getConnectionToken } from '@nestjs/mongoose';
import { InMemoryEmailTokenStore, InMemorySessionStore, InMemoryOidcStateStore, PasswordHasher } from '@nestjs/authentication';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuthorizationModule } from '@nestjs/authorization';
import { PlatformModule } from '../../../platform/platform.module.js';
import { CursorModule } from '../../../platform/pagination/cursor.module.js';
import { SettingsRepository } from '../../../settings/repositories/settings.repository.js';
import { AuditRepository } from '../../../audit/repositories/audit.repository.js';
import { IdentityModule } from '../../identity.module.js';
import { IdentitiesRepository } from '../../identities/repositories/identities.repository.js';
import { MailSealer } from '../../mail/services/mail.sealer.js';
import { MailOutboxRepository } from '../../mail/repositories/mail.outbox.repository.js';
import { EmailTokenMongoStore } from '../../stores/mongo/email.token.mongo.store.js';
import { OidcStateMongoStore } from '../../stores/mongo/oidc.state.mongo.store.js';
import { SessionMongoStore } from '../../stores/mongo/session.mongo.store.js';
import { UsersRepository } from '../../users/repositories/users.repository.js';
import { InMemoryIdentitiesRepository } from '../support/in.memory.identities.repository.js';
import { InMemoryMailOutboxRepository } from '../support/in.memory.mail.outbox.repository.js';
import { InMemoryUsersRepository } from '../support/in.memory.users.repository.js';

const KEY = Buffer.alloc(32, 7);

/** Stands in for the Mongo connection so the module graph can be built without a database. */
@Global()
@Module({
  providers: [{ provide: getConnectionToken(), useValue: { models: {}, model: () => ({}) } }],
  exports: [getConnectionToken()],
})
class FakeConnectionModule {}

function link_in(outbox: InMemoryMailOutboxRepository, type: string): string {
  const job = [...outbox.all].reverse().find((row) => row.type === type);
  if (!job) throw new Error(`no ${type} mail queued`);
  const text = new MailSealer(KEY).open(job.payload, `mail:${job._id}`).text;
  const url = /https?:\/\/\S+/.exec(text)?.[0];
  if (!url) throw new Error('no link in mail');
  return new URL(url).searchParams.get('token') ?? '';
}

describe('identity flows over HTTP (in-memory stores)', () => {
  let app: INestApplication;
  let outbox: InMemoryMailOutboxRepository;

  beforeAll(async () => {
    Object.assign(process.env, {
      NODE_ENV: 'test', APP_ORIGIN: 'http://localhost:5173', MAIL_FROM: 'no-reply@example.test',
      MAIL_ENCRYPTION_KEY: KEY.toString('base64'),
    });
    outbox = new InMemoryMailOutboxRepository();
    const moduleRef = await Test.createTestingModule({ imports: [FakeConnectionModule, PlatformModule, CursorModule, IdentityModule, AuthorizationModule.forRoot()] })
      .overrideProvider(SettingsRepository).useValue({
        find: async () => ({ registration_open: true, comments_open: true, version: 1 }), insert_if_absent: async () => undefined, update: async () => null,
      })
      .overrideProvider(AuditRepository).useValue({ insert: async () => undefined, find: async () => [] })
      .overrideProvider(UsersRepository).useValue(new InMemoryUsersRepository())
      .overrideProvider(IdentitiesRepository).useValue(new InMemoryIdentitiesRepository())
      .overrideProvider(MailOutboxRepository).useValue(outbox)
      .overrideProvider(SessionMongoStore).useValue(new InMemorySessionStore())
      .overrideProvider(OidcStateMongoStore).useValue(new InMemoryOidcStateStore())
      .overrideProvider(EmailTokenMongoStore).useValue(new InMemoryEmailTokenStore())
      .overrideProvider(PasswordHasher).useValue(new PasswordHasher({ logN: 10 }))
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());

  const credentials = { email: 'lin@example.org', handle: 'lin', password: 'correct horse battery', display_name: 'Lin' };

  it('registers, blocks sign-in until the address is confirmed, then signs in', async () => {
    const http = request(app.getHttpServer());

    await http.post('/public/auth/register').send(credentials).expect(202);
    await http.post('/public/auth/login').send({ email: credentials.email, password: credentials.password }).expect(403)
      .expect((res) => expect(res.body.code).toBe('email_unverified'));

    await http.post('/public/auth/verify').send({ token: link_in(outbox, 'email_verification') }).expect(204);
    const login = await http.post('/public/auth/login').send({ email: credentials.email, password: credentials.password }).expect(200);

    expect(login.headers['set-cookie']).toBeDefined();
    const cookie = (login.headers['set-cookie'] as unknown as string[]).map((c) => c.split(';')[0]).join('; ');
    const methods = await http.get('/me/identities').set('Cookie', cookie).expect(200);
    expect(methods.body).toEqual({ has_password: true, providers: [] });
    const profile = await http.get('/me/profile').set('Cookie', cookie).expect(200);
    expect(profile.body).toMatchObject({ handle: 'lin', role: 'reader', can_enroll: true });
    expect(profile.body).not.toHaveProperty('password_hash');
    await http.post('/me/author').set('Cookie', cookie).send({ terms_version: 'v1' }).expect(204);
    await http.post('/me/author').set('Cookie', cookie).send({ terms_version: 'v1' }).expect(409);
    await http.get('/me/identities').expect(401);
    await http.post('/public/auth/logout').set('Cookie', cookie).expect(204);
    await http.get('/me/identities').set('Cookie', cookie).expect(401);
  });

  it('rejects a wrong password with the same answer as an unknown email', async () => {
    const http = request(app.getHttpServer());

    const wrong = await http.post('/public/auth/login').send({ email: credentials.email, password: 'not the password' }).expect(401);
    const unknown = await http.post('/public/auth/login').send({ email: 'nobody@example.org', password: 'not the password' }).expect(401);

    expect({ ...wrong.body, request_id: '' }).toEqual({ ...unknown.body, request_id: '' });
  });

  it('rejects malformed input before it reaches the service', async () => {
    await request(app.getHttpServer()).post('/public/auth/register').send({ email: 'nope', handle: 'X', password: 'short', display_name: '' }).expect(400);
    await request(app.getHttpServer()).post('/public/auth/login').send({ email: credentials.email, password: 'x', extra: 1 }).expect(400);
  });

  it('resets a forgotten password through a mailed single-use link', async () => {
    const http = request(app.getHttpServer());

    await http.post('/public/auth/forgot').send({ email: credentials.email }).expect(202);
    await vi_wait(() => outbox.all.some((job) => job.type === 'password_reset'));
    const token = link_in(outbox, 'password_reset');
    await http.post('/public/auth/reset').send({ token, password: 'a brand new passphrase' }).expect(204);
    await http.post('/public/auth/reset').send({ token, password: 'a brand new passphrase' }).expect(400);

    await http.post('/public/auth/login').send({ email: credentials.email, password: credentials.password }).expect(401);
    await http.post('/public/auth/login').send({ email: credentials.email, password: 'a brand new passphrase' }).expect(200);
  });

  it('answers 404 for an unknown OIDC provider and 202 for an unknown reset address', async () => {
    await request(app.getHttpServer()).get('/public/auth/oidc/github').expect(404);
    await request(app.getHttpServer()).post('/public/auth/forgot').send({ email: 'ghost@example.org' }).expect(202);
  });
});

async function vi_wait(condition: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 100 && !condition(); attempt += 1) await new Promise((resolve) => setTimeout(resolve, 20));
}
