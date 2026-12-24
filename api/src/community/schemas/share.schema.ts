import { Schema } from 'mongoose';
import { MAX_SHARE_NOTE } from '../domain/share.domain.js';

export const SHARES_COLLECTION = 'shares';

export const share_schema = new Schema({
  _id: { type: String, required: true },
  user_id: { type: String, required: true },
  post_id: { type: String, required: true },
  note: { type: String, maxlength: MAX_SHARE_NOTE },
  created_at: { type: Date, required: true },
}, { collection: SHARES_COLLECTION, versionKey: false, timestamps: false });

// Sharing the same post again replaces the earlier share rather than filling the page with copies.
share_schema.index({ user_id: 1, post_id: 1 }, { unique: true });
share_schema.index({ user_id: 1, created_at: -1, _id: -1 });
