import { Schema } from 'mongoose';
import { AUDIT_TARGET_TYPES } from '../domain/audit.event.domain.js';

export const AUDIT_COLLECTION = 'audit_events';

export const audit_event_schema = new Schema({
  _id: { type: String, required: true },
  actor_id: { type: String, required: true },
  action: { type: String, required: true, maxlength: 64 },
  target_type: { type: String, required: true, enum: AUDIT_TARGET_TYPES },
  target_id: { type: String, required: true, maxlength: 64 },
  reason: { type: String, required: true, maxlength: 500 },
  request_id: { type: String, required: true, maxlength: 64 },
  result: { type: String, required: true, enum: ['success'] },
  created_at: { type: Date, required: true },
  expires_at: { type: Date, required: true },
}, { collection: AUDIT_COLLECTION, versionKey: false, timestamps: false });

audit_event_schema.index({ created_at: -1, _id: -1 });
audit_event_schema.index({ actor_id: 1, created_at: -1, _id: -1 });
audit_event_schema.index({ action: 1, created_at: -1, _id: -1 });
audit_event_schema.index({ expires_at: 1 });
