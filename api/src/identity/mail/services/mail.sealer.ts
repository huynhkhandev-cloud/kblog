import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { MailPayload } from '../domain/mail.job.domain.js';

const NONCE_BYTES = 12;
const TAG_BYTES = 16;

const mail_payload_schema = z.object({ to: z.email().max(320), subject: z.string().max(998), text: z.string().max(100_000) }).strict();

/** AES-256-GCM seal for queued mail. The job id is authenticated, so a payload cannot be moved to another job. */
export class MailSealer {
  constructor(private readonly key: Buffer) {
    if (key.length !== 32) throw new RangeError('The mail encryption key must be 32 bytes');
  }

  seal(payload: MailPayload, aad: string): string {
    const nonce = randomBytes(NONCE_BYTES);
    const cipher = createCipheriv('aes-256-gcm', this.key, nonce);
    cipher.setAAD(Buffer.from(aad, 'utf8'));
    const body = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
    return Buffer.concat([nonce, cipher.getAuthTag(), body]).toString('base64url');
  }

  open(sealed: string, aad: string): MailPayload {
    const bytes = Buffer.from(sealed, 'base64url');
    if (bytes.length <= NONCE_BYTES + TAG_BYTES) throw new Error('The sealed mail payload is malformed');
    const decipher = createDecipheriv('aes-256-gcm', this.key, bytes.subarray(0, NONCE_BYTES));
    decipher.setAAD(Buffer.from(aad, 'utf8'));
    decipher.setAuthTag(bytes.subarray(NONCE_BYTES, NONCE_BYTES + TAG_BYTES));
    const plain = Buffer.concat([decipher.update(bytes.subarray(NONCE_BYTES + TAG_BYTES)), decipher.final()]);
    return mail_payload_schema.parse(JSON.parse(plain.toString('utf8')));
  }
}
