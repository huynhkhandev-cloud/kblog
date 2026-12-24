import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';

export interface Delegation {
  readonly enabled: boolean;
  readonly changed_by?: string;
  readonly changed_at?: Date;
}

export interface TermChange {
  readonly action: 'created' | 'renamed' | 'deleted' | 'retired';
  readonly name: string;
  readonly from?: string;
  readonly reason: string;
}

export interface Curation {
  readonly enabled: boolean;
  readonly last_at?: Date;
  readonly changes: readonly TermChange[];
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

  /** How the AI looks after one kind of term. On unless an admin turned it off. */
  async curation(kind: 'category' | 'tag'): Promise<Curation> {
    const row = await this.connection.collection<Curation & { _id: string }>('ai_curation').findOne({ _id: kind });
    return { enabled: row?.enabled ?? true, changes: row?.changes ?? [], ...(row?.last_at && { last_at: row.last_at }) };
  }

  async save_curation(kind: 'category' | 'tag', patch: Partial<Curation>): Promise<void> {
    await this.connection.collection<Curation & { _id: string }>('ai_curation').updateOne({ _id: kind }, { $set: patch }, { upsert: true });
  }

  async set(enabled: boolean, by: string, at: Date): Promise<void> {
    await this.rows().updateOne({ _id: REPORTS }, { $set: { enabled, changed_by: by, changed_at: at } }, { upsert: true });
  }
}
