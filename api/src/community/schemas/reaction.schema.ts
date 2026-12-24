import { Schema } from 'mongoose';
import { REACTION_KINDS } from '../domain/reaction.domain.js';

export const REACTIONS_COLLECTION = 'comment_reactions';

export const reaction_schema = new Schema({
  _id: { type: String, required: true },
  comment_id: { type: String, required: true },
  post_id: { type: String, required: true },
  user_id: { type: String, required: true },
  kind: { type: String, required: true, enum: REACTION_KINDS },
  created_at: { type: Date, required: true },
}, { collection: REACTIONS_COLLECTION, versionKey: false, timestamps: false });

reaction_schema.index({ comment_id: 1, user_id: 1 }, { unique: true });
reaction_schema.index({ user_id: 1, post_id: 1 });
