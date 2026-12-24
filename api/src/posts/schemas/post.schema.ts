import { Schema } from 'mongoose';
import { POST_STATUSES } from '../domain/post.domain.js';

export const POSTS_COLLECTION = 'posts';

const copy_schema = new Schema({
  title: { type: String, required: true, maxlength: 160 },
  markdown: { type: String, required: true, maxlength: 100_000 },
  category_id: { type: String },
  tag_ids: { type: [String], default: [] },
  cover_id: { type: String },
  cover_alt: { type: String, maxlength: 160 },
  ai_assisted: { type: Boolean },
}, { _id: false });

const snapshot_schema = new Schema({
  title: { type: String, required: true, maxlength: 160 },
  category_id: { type: String, required: true },
  tag_ids: { type: [String], default: [] },
  cover_id: { type: String },
  cover_alt: { type: String, maxlength: 160 },
  html: { type: String, required: true, maxlength: 524_288 },
  plain_text: { type: String, required: true, maxlength: 100_000 },
  excerpt: { type: String, required: true, maxlength: 240 },
  renderer_version: { type: Number, required: true },
  markdown: { type: String, required: true },
  ai_assisted: { type: Boolean },
}, { _id: false });

export const post_schema = new Schema({
  _id: { type: String, required: true },
  author_id: { type: String, required: true },
  slug: { type: String, maxlength: 100 },
  status: { type: String, required: true, enum: POST_STATUSES },
  working: { type: copy_schema },
  live: { type: snapshot_schema },
  published_at: { type: Date },
  live_updated_at: { type: Date },
  deleted_at: { type: Date },
  version: { type: Number, required: true },
  like_count: { type: Number, required: true, default: 0 },
  comment_count: { type: Number, required: true, default: 0 },
  engagement_revision: { type: Number, required: true, default: 0 },
  created_at: { type: Date, required: true },
  updated_at: { type: Date, required: true },
}, { collection: POSTS_COLLECTION, versionKey: false, timestamps: false });

post_schema.index({ slug: 1 }, { unique: true, partialFilterExpression: { slug: { $type: 'string' } } });
post_schema.index({ status: 1, published_at: -1, _id: -1 });
post_schema.index({ status: 1, author_id: 1, published_at: -1, _id: -1 });
post_schema.index({ status: 1, 'live.category_id': 1, published_at: -1, _id: -1 });
post_schema.index({ status: 1, 'live.tag_ids': 1, published_at: -1, _id: -1 });
post_schema.index({ author_id: 1, updated_at: -1, _id: -1 });
post_schema.index({ status: 1, updated_at: -1, _id: -1 });
post_schema.index({ 'live.title': 'text', 'live.plain_text': 'text' }, { default_language: 'none' });
post_schema.index({ 'working.cover_id': 1 });
post_schema.index({ 'live.cover_id': 1 });
post_schema.index({ deleted_at: 1 }, { partialFilterExpression: { deleted_at: { $exists: true } } });
