import { Schema } from 'mongoose';

export const EMAIL_TOKEN_COLLECTION = 'auth_email_tokens';

export const email_token_schema = new Schema({
  _id: { type: String, required: true },
  purpose: { type: String, required: true, enum: ['password-reset', 'email-verification'] },
  user_id: { type: String, required: true },
  email: { type: String, required: true },
  fingerprint: { type: String },
  created_at: { type: Date, required: true },
  expires_at: { type: Date, required: true },
}, { collection: EMAIL_TOKEN_COLLECTION, versionKey: false, timestamps: false });

email_token_schema.index({ user_id: 1, purpose: 1 });
email_token_schema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });
