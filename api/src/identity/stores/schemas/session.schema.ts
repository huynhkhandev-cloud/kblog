import { Schema } from 'mongoose';

export const SESSION_COLLECTION = 'auth_sessions';

export const session_schema = new Schema({
  _id: { type: String, required: true },
  user_id: { type: String, required: true },
  created_at: { type: Date, required: true },
  expires_at: { type: Date, required: true },
  last_active_at: { type: Date, required: true },
  mfa: { type: String, enum: ['pending', 'verified'] },
  metadata: { type: Schema.Types.Mixed },
  extra: { type: Schema.Types.Mixed },
}, { collection: SESSION_COLLECTION, versionKey: false, timestamps: false });

session_schema.index({ user_id: 1 });
session_schema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });
