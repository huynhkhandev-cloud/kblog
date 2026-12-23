import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MailConnectionError, MailMessageError, MailSmtpError } from '@nestjs/mail';
import { MailOutboxService } from '../../../mail/services/mail.outbox.service.js';
import { MailSealer } from '../../../mail/services/mail.sealer.js';
import { MailWorkerService, MAIL_MAX_ATTEMPTS } from '../../../mail/services/mail.worker.service.js';
import { InMemoryMailOutboxRepository } from '../../support/in.memory.mail.outbox.repository.js';

const sealer = new MailSealer(Buffer.alloc(32, 3));

function smtp_error(permanent: boolean, command: string, code: number): MailSmtpError {
  const error = Object.create(MailSmtpError.prototype) as MailSmtpError;
  Object.assign(error, { permanent, command, code, message: 'smtp' });
  return error;
}

describe('MailWorkerService', () => {
  let repo: InMemoryMailOutboxRepository;
  let outbox: MailOutboxService;
  let send: ReturnType<typeof vi.fn>;
  let worker: MailWorkerService;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-23T10:00:00Z'));
    repo = new InMemoryMailOutboxRepository();
    outbox = new MailOutboxService(repo, sealer);
    send = vi.fn(async () => ({ messageId: 'm', accepted: [], attempts: 1 }));
    worker = new MailWorkerService(repo, { send } as never, sealer);
  });
  afterEach(() => vi.useRealTimers());

  it('reports idle when nothing is due', async () => {
    expect(await worker.process_next()).toBe('idle');
    expect(send).not.toHaveBeenCalled();
  });

  it('delivers a queued mail with a stable idempotency key and marks it sent', async () => {
    await outbox.send_action('password_reset', 'lin@example.org', 'Reset', 'link');

    expect(await worker.process_next()).toBe('sent');

    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0]![0]).toMatchObject({
      to: 'lin@example.org', subject: 'Reset', text: 'link', retry: false, idempotencyKey: repo.all[0]!.event_id,
    });
    expect(repo.all[0]).toMatchObject({ status: 'sent', attempts: 1 });
    expect(repo.all[0]!.lease_owner).toBeUndefined();
    expect(await worker.process_next()).toBe('idle');
  });

  it('schedules a retry with exponential backoff after a transient failure', async () => {
    await outbox.notify('lin@example.org', 's', 't');
    send.mockRejectedValueOnce(new MailConnectionError('connect', 'down' as never));

    expect(await worker.process_next()).toBe('retry');

    const job = repo.all[0]!;
    expect(job).toMatchObject({ status: 'pending', attempts: 1 });
    expect(job.next_attempt_at.getTime() - Date.now()).toBe(20_000);
    expect(await worker.process_next()).toBe('idle');

    vi.setSystemTime(Date.now() + 20_001);
    expect(await worker.process_next()).toBe('sent');
  });

  it('treats an authentication failure at RCPT TO as retryable', async () => {
    await outbox.notify('lin@example.org', 's', 't');
    send.mockRejectedValueOnce(smtp_error(true, 'RCPT TO', 530));

    expect(await worker.process_next()).toBe('retry');
  });

  it.each([
    ['a malformed message', new MailMessageError('payload', 'bad')],
    ['a permanent recipient rejection', smtp_error(true, 'RCPT TO', 550)],
  ])('marks %s dead at once', async (_label, failure) => {
    await outbox.notify('lin@example.org', 's', 't');
    send.mockRejectedValueOnce(failure);

    expect(await worker.process_next()).toBe('dead');
    expect(repo.all[0]!.status).toBe('dead');
  });

  it('gives up after the last attempt', async () => {
    await outbox.notify('lin@example.org', 's', 't');
    send.mockRejectedValue(new MailConnectionError('connect', 'down' as never));

    const outcomes: string[] = [];
    for (let attempt = 0; attempt < MAIL_MAX_ATTEMPTS; attempt += 1) {
      outcomes.push(await worker.process_next());
      vi.setSystemTime(Date.now() + 3_700_000);
    }

    expect(outcomes.at(-1)).toBe('dead');
    expect(repo.all[0]).toMatchObject({ status: 'dead', attempts: MAIL_MAX_ATTEMPTS });
    expect(await worker.process_next()).toBe('idle');
  });

  it('reclaims a job whose worker died after its lease expired', async () => {
    await outbox.notify('lin@example.org', 's', 't');
    const other = new MailWorkerService(repo, { send: vi.fn(() => new Promise(() => undefined)) } as never, sealer);
    void other.process_next();
    await vi.waitFor(() => expect(repo.all[0]!.status).toBe('processing'));

    expect(await worker.process_next()).toBe('idle');
    vi.setSystemTime(Date.now() + 121_000);
    expect(await worker.process_next()).toBe('sent');
    expect(repo.all[0]!.attempts).toBe(2);
  });

  it('does not deliver a payload sealed under another key, and retries it', async () => {
    const stranger = new MailOutboxService(repo, new MailSealer(Buffer.alloc(32, 8)));
    await stranger.notify('lin@example.org', 's', 't');

    expect(await worker.process_next()).toBe('retry');
    expect(send).not.toHaveBeenCalled();
  });
});
