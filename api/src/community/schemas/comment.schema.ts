import { Schema } from 'mongoose';
import { COMMENT_STATUSES } from '../domain/comment.domain.js';

export const COMMENTS_COLLECTION = 'comments';

export const comment_schema = new Schema({
  _id: { type: String, required: true },
  post_id: { type: String, required: true },
  author_id: { type: String, required: true },
  parent_id: { type: String },
  body: { type: String, maxlength: 2000 },
  status: { type: String, required: true, enum: COMMENT_STATUSES },
  version: { type: Number, required: true },
  created_at: { type: Date, required: true },
  updated_at: { type: Date, required: true },
  deleted_at: { type: Date },
}, { collection: COMMENTS_COLLECTION, versionKey: false, timestamps: false });

comment_schema.index({ post_id: 1, status: 1, created_at: -1, _id: -1 });
comment_schema.index({ status: 1, created_at: -1, _id: -1 });
comment_schema.index({ parent_id: 1, status: 1, created_at: 1 });
