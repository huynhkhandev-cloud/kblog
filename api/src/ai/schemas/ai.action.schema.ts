import { Schema } from 'mongoose';
import { AI_ACTION_KINDS, AI_ACTION_RETENTION_DAYS } from '../domain/ai.action.domain.js';

export const AI_ACTIONS_COLLECTION = 'ai_actions';

export const ai_action_schema = new Schema({
  _id: { type: String, required: true },
  kind: { type: String, required: true, enum: AI_ACTION_KINDS },
  key: { type: String, required: true },
  at: { type: Date, required: true },
}, { collection: AI_ACTIONS_COLLECTION, versionKey: false, timestamps: false });

ai_action_schema.index({ kind: 1, key: 1 }, { unique: true });
ai_action_schema.index({ kind: 1, at: -1 });
ai_action_schema.index({ at: 1 }, { expireAfterSeconds: AI_ACTION_RETENTION_DAYS * 86_400 });
