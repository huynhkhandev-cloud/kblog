import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';

export interface Delegation {
  readonly enabled: boolean;
  readonly changed_by?: string;
  readonly changed_at?: Date;
}

interface Row extends Delegation { _id: string }
const REPORTS = 'reports';

/** Whether staff have let the AI act on reports by itself. Off until an admin turns it on. */
@Injectable()
export class AiDelegationRepository {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  private rows() {
    return this.connection.collection<Row>('ai_delegation');
  }

  async read(): Promise<Delegation> {
    return (await this.rows().findOne({ _id: REPORTS })) ?? { enabled: false };
  }

  async set(enabled: boolean, by: string, at: Date): Promise<void> {
    await this.rows().updateOne({ _id: REPORTS }, { $set: { enabled, changed_by: by, changed_at: at } }, { upsert: true });
  }
}
