export const AUDIT_TARGET_TYPES = ['user', 'post', 'comment', 'term', 'report', 'settings'] as const;
export type AuditTargetType = (typeof AUDIT_TARGET_TYPES)[number];

export const AUDIT_RETENTION_DAYS = 365;

export interface AuditEvent {
  readonly _id: string;
  readonly actor_id: string;
  /** The OpenAPI operationId of the staff mutation. */
  readonly action: string;
  readonly target_type: AuditTargetType;
  readonly target_id: string;
  readonly reason: string;
  readonly request_id: string;
  readonly result: 'success';
  readonly created_at: Date;
  readonly expires_at: Date;
}

export type NewAuditEvent = Omit<AuditEvent, '_id' | 'result' | 'created_at' | 'expires_at'>;
