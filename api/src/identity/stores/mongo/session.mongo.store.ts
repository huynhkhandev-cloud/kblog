import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { SessionRecord, SessionStore } from '@nestjs/authentication';
import type { Model } from 'mongoose';
import { SESSION_COLLECTION } from '../schemas/session.schema.js';

interface SessionRow {
  _id: string;
  user_id: string;
  created_at: Date;
  expires_at: Date;
  last_active_at: Date;
  mfa?: NonNullable<SessionRecord['mfa']>;
  metadata?: Record<string, unknown>;
  extra?: SessionRecord['extra'];
}

export const SESSION_MODEL = SESSION_COLLECTION;

function to_record(row: SessionRow): SessionRecord {
  return {
    id: row._id, userId: row.user_id, createdAt: row.created_at, expiresAt: row.expires_at, lastActiveAt: row.last_active_at,
    ...(row.mfa ? { mfa: row.mfa } : {}), ...(row.metadata && { metadata: row.metadata }), ...(row.extra !== undefined ? { extra: row.extra } : {}),
  };
}

@Injectable()
export class SessionMongoStore implements SessionStore {
  constructor(@InjectModel(SESSION_MODEL) private readonly model: Model<SessionRow>) {}

  async getSession(id: string): Promise<SessionRecord | undefined> {
    const row = (await this.model.findById(id).lean()) as SessionRow | null;
    return row && row.expires_at > new Date() ? to_record(row) : undefined;
  }

  async createSession(record: SessionRecord): Promise<void> {
    const row: SessionRow = {
      _id: record.id, user_id: record.userId, created_at: record.createdAt, expires_at: record.expiresAt,
      last_active_at: record.lastActiveAt, ...(record.mfa ? { mfa: record.mfa } : {}),
      ...(record.metadata && { metadata: record.metadata }), ...(record.extra !== undefined ? { extra: record.extra } : {}),
    };
    await this.model.create(row);
  }

  async touchSession(id: string, lastActiveAt: Date): Promise<void> {
    await this.model.updateOne({ _id: id }, { $set: { last_active_at: lastActiveAt } });
  }

  async deleteSession(id: string): Promise<boolean> {
    return (await this.model.deleteOne({ _id: id })).deletedCount === 1;
  }

  async listUserSessions(userId: string): Promise<SessionRecord[]> {
    const rows = (await this.model.find({ user_id: userId, expires_at: { $gt: new Date() } }).lean()) as SessionRow[];
    return rows.map(to_record);
  }

  async deleteUserSessions(userId: string): Promise<void> {
    await this.model.deleteMany({ user_id: userId });
  }
}
