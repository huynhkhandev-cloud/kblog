import { beforeEach, describe, expect, it } from 'vitest';
import { MailOutboxService, MAIL_QUEUE_MAX } from '../../../mail/services/mail.outbox.service.js';
import { MailSealer } from '../../../mail/services/mail.sealer.js';
import { InMemoryMailOutboxRepository } from '../../support/in.memory.mail.outbox.repository.js';

const sealer = new MailSealer(Buffer.alloc(32, 3));

describe('MailOutboxService', () => {
  let repo: InMemoryMailOutboxRepository;
  let service: MailOutboxService;
  beforeEach(() => {
    repo = new InMemoryMailOutboxRepository();
    service = new MailOutboxService(repo, sealer);
  });

  it('queues a sealed, pending job that is due immediately', async () => {
    await service.notify('lin@example.org', 'Linked', 'Google was linked');

    const [job] = repo.all;
    expect(job).toMatchObject({ type: 'security_notification', status: 'pending', attempts: 0 });
    expect(job!.event_id).toBe(job!._id);
    expect(job!.next_attempt_at.getTime()).toBeLessThanOrEqual(Date.now());
    expect(job!.payload).not.toContain('lin@example.org');
    expect(sealer.open(job!.payload, `mail:${job!._id}`)).toEqual({ to: 'lin@example.org', subject: 'Linked', text: 'Google was linked' });
  });

  it('keeps a job for the retention window', async () => {
    await service.send_action('password_reset', 'lin@example.org', 'Reset', 'link');

    const [job] = repo.all;
    const days = (job!.purge_at.getTime() - job!.created_at.getTime()) / 86_400_000;
    expect(days).toBe(7);
    expect(job!.type).toBe('password_reset');
  });

  it('answers 503 when the queue is full and queues nothing more', async () => {
    for (let index = 0; index < MAIL_QUEUE_MAX; index += 1) {
      await repo.insert({
        _id: String(index), event_id: String(index), type: 't', payload: 'x', status: 'pending', attempts: 0,
        next_attempt_at: new Date(), created_at: new Date(), purge_at: new Date(Date.now() + 1e9),
      });
    }

    await expect(service.notify('lin@example.org', 's', 't')).rejects.toMatchObject({ status: 503 });
    expect(repo.all).toHaveLength(MAIL_QUEUE_MAX);
  });
});
