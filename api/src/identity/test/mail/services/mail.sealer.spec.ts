import { describe, expect, it } from 'vitest';
import { MailSealer } from '../../../mail/services/mail.sealer.js';

const key = Buffer.alloc(32, 9);

describe('MailSealer', () => {
  const payload = { to: 'lin@example.org', subject: 'Reset', text: 'https://app.example.test/reset?token=abc' };

  it('round-trips a payload bound to its job id', () => {
    const sealer = new MailSealer(key);

    expect(sealer.open(sealer.seal(payload, 'mail:1'), 'mail:1')).toEqual(payload);
  });

  it('never stores the plaintext', () => {
    const sealed = new MailSealer(key).seal(payload, 'mail:1');

    expect(sealed).not.toContain('lin@example.org');
    expect(Buffer.from(sealed, 'base64url').toString('utf8')).not.toContain('token=abc');
  });

  it('uses a fresh nonce for every seal', () => {
    const sealer = new MailSealer(key);

    expect(sealer.seal(payload, 'mail:1')).not.toBe(sealer.seal(payload, 'mail:1'));
  });

  it('refuses a payload moved to another job', () => {
    const sealer = new MailSealer(key);

    expect(() => sealer.open(sealer.seal(payload, 'mail:1'), 'mail:2')).toThrow();
  });

  it('refuses a tampered payload and a different key', () => {
    const sealed = new MailSealer(key).seal(payload, 'mail:1');
    const bytes = Buffer.from(sealed, 'base64url');
    bytes[bytes.length - 1] = bytes[bytes.length - 1]! ^ 1;

    expect(() => new MailSealer(key).open(bytes.toString('base64url'), 'mail:1')).toThrow();
    expect(() => new MailSealer(Buffer.alloc(32, 1)).open(sealed, 'mail:1')).toThrow();
  });

  it('rejects a key that is not 32 bytes', () => {
    expect(() => new MailSealer(Buffer.alloc(16))).toThrow(RangeError);
  });

  it('rejects a payload that is not one mail message', () => {
    const sealer = new MailSealer(key);
    const sealed = sealer.seal({ to: 'not-an-address', subject: 's', text: 't' } as never, 'mail:1');

    expect(() => sealer.open(sealed, 'mail:1')).toThrow();
  });
});
