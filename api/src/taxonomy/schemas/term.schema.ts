import { Schema } from 'mongoose';
import { TERM_KINDS, TERM_STATUSES } from '../domain/term.domain.js';

export const TERMS_COLLECTION = 'terms';

export const term_schema = new Schema({
  _id: { type: String, required: true },
  kind: { type: String, required: true, enum: TERM_KINDS },
  slug: { type: String, required: true, maxlength: 80 },
  name: { type: String, required: true, maxlength: 60 },
  status: { type: String, required: true, enum: TERM_STATUSES },
  version: { type: Number, required: true },
  created_at: { type: Date, required: true },
  updated_at: { type: Date, required: true },
}, { collection: TERMS_COLLECTION, versionKey: false, timestamps: false });

term_schema.index({ kind: 1, slug: 1 }, { unique: true });
term_schema.index({ kind: 1, status: 1, created_at: -1, _id: -1 });
term_schema.index({ kind: 1, created_at: -1, _id: -1 });
