import { Schema } from 'mongoose';
import { FOLLOW_KINDS } from '../domain/follow.domain.js';

export const FOLLOWS_COLLECTION = 'follows';

export const follow_schema = new Schema({
  _id: { type: String, required: true },
  user_id: { type: String, required: true },
  kind: { type: String, required: true, enum: FOLLOW_KINDS },
  target_id: { type: String, required: true },
  created_at: { type: Date, required: true },
}, { collection: FOLLOWS_COLLECTION, versionKey: false, timestamps: false });

follow_schema.index({ user_id: 1, kind: 1, target_id: 1 }, { unique: true });
follow_schema.index({ user_id: 1, created_at: -1, _id: -1 });
follow_schema.index({ kind: 1, target_id: 1 });
