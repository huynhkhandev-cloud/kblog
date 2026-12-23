import { Schema } from 'mongoose';

export const OIDC_STATE_COLLECTION = 'auth_oidc_states';

export const oidc_state_schema = new Schema({
  _id: { type: String, required: true },
  provider: { type: String, required: true },
  nonce: { type: String },
  code_verifier: { type: String, required: true },
  redirect_to: { type: String },
  created_at: { type: Date, required: true },
  expires_at: { type: Date, required: true },
  link: { type: new Schema({ user_id: String, session_id: String }, { _id: false }) },
}, { collection: OIDC_STATE_COLLECTION, versionKey: false, timestamps: false });

oidc_state_schema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });
