import { Schema } from 'mongoose';
import { INTERACTION_KINDS } from '../domain/interaction.domain.js';

export const INTERACTIONS_COLLECTION = 'interactions';

export const interaction_schema = new Schema({
  _id: { type: String, required: true },
  user_id: { type: String, required: true },
  post_id: { type: String, required: true },
  kind: { type: String, required: true, enum: INTERACTION_KINDS },
  created_at: { type: Date, required: true },
}, { collection: INTERACTIONS_COLLECTION, versionKey: false, timestamps: false });

interaction_schema.index({ user_id: 1, post_id: 1, kind: 1 }, { unique: true });
interaction_schema.index({ user_id: 1, kind: 1, created_at: -1, _id: -1 });
interaction_schema.index({ post_id: 1, kind: 1 });
