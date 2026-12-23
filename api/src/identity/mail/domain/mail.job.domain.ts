export type MailJobStatus = 'pending' | 'processing' | 'sent' | 'dead';

/** `payload` is sealed (AES-256-GCM) because action mails carry single-use links. */
export interface MailJob {
  readonly _id: string;
  readonly event_id: string;
  readonly type: string;
  readonly payload: string;
  readonly status: MailJobStatus;
  readonly attempts: number;
  readonly next_attempt_at: Date;
  readonly lease_owner?: string;
  readonly lease_until?: Date;
  readonly created_at: Date;
  readonly purge_at: Date;
  readonly sent_at?: Date;
}

export interface MailPayload {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
}
