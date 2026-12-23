import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { EmailTokenPurpose, EmailTokenRecord, EmailTokenStore } from '@nestjs/authentication';
import type { Model } from 'mongoose';
import { EMAIL_TOKEN_COLLECTION } from '../schemas/email.token.schema.js';

interface EmailTokenRow {
  _id: string;
  purpose: EmailTokenPurpose;
  user_id: string;
  email: string;
  fingerprint?: string;
  created_at: Date;
  expires_at: Date;
}

export const EMAIL_TOKEN_MODEL = EMAIL_TOKEN_COLLECTION;

@Injectable()
export class EmailTokenMongoStore implements EmailTokenStore {
  constructor(@InjectModel(EMAIL_TOKEN_MODEL) private readonly model: Model<EmailTokenRow>) {}

  async saveEmailToken(record: EmailTokenRecord): Promise<void> {
    await this.model.create({
      _id: record.id, purpose: record.purpose, user_id: record.userId, email: record.email, fingerprint: record.fingerprint,
      created_at: record.createdAt, expires_at: record.expiresAt,
    });
  }

  /** Single use: the delete is the claim, so a second click on the same link finds nothing. */
  async consumeEmailToken(id: string, purpose: EmailTokenPurpose): Promise<EmailTokenRecord | undefined> {
    const row = (await this.model.findOneAndDelete({ _id: id, purpose }).lean()) as EmailTokenRow | null;
    if (!row || row.expires_at <= new Date()) return undefined;
    return {
      id: row._id, purpose: row.purpose, userId: row.user_id, email: row.email, createdAt: row.created_at, expiresAt: row.expires_at,
      ...(row.fingerprint && { fingerprint: row.fingerprint }),
    };
  }

  async deleteUserEmailTokens(userId: string, purpose: EmailTokenPurpose): Promise<void> {
    await this.model.deleteMany({ user_id: userId, purpose });
  }
}
