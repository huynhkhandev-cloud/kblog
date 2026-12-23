import { Schema } from 'mongoose';
import { ACTIVITY_KINDS } from '../domain/activity.domain.js';

export const ACTIVITY_COLLECTION = 'activity_events';

export const activity_schema = new Schema({
  _id: { type: String, required: true },
  kind: { type: String, required: true, enum: ACTIVITY_KINDS },
  user_id: { type: String, required: true },
  subject_id: { type: String, required: true },
  created_at: { type: Date, required: true },
  expires_at: { type: Date, required: true },
}, { collection: ACTIVITY_COLLECTION, versionKey: false, timestamps: false });

activity_schema.index({ kind: 1, subject_id: 1 }, { unique: true });
activity_schema.index({ kind: 1, created_at: 1, user_id: 1 });
activity_schema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });
