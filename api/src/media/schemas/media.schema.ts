import { Schema } from 'mongoose';
import { MEDIA_STATUSES, MEDIA_TYPES } from '../domain/media.domain.js';

export const MEDIA_COLLECTION = 'media';

const variant_schema = new Schema({
  size: { type: String, enum: ['small', 'large'], required: true },
  key: { type: String, required: true, maxlength: 256 },
  width: { type: Number, required: true },
  height: { type: Number, required: true },
}, { _id: false });

export const media_schema = new Schema({
  _id: { type: String, required: true },
  owner_id: { type: String, required: true },
  content_type: { type: String, required: true, enum: MEDIA_TYPES },
  bytes: { type: Number, required: true },
  staging_key: { type: String, required: true, maxlength: 256 },
  status: { type: String, required: true, enum: MEDIA_STATUSES },
  attempts: { type: Number, required: true, default: 0 },
  expires_at: { type: Date, required: true },
  queued_at: { type: Date },
  lease_until: { type: Date },
  lease_id: { type: String },
  variants: { type: [variant_schema], default: undefined },
  failure_code: { type: String, maxlength: 40 },
  reclaimed_at: { type: Date },
  created_at: { type: Date, required: true },
  updated_at: { type: Date, required: true },
}, { collection: MEDIA_COLLECTION, versionKey: false, timestamps: false });

media_schema.index({ staging_key: 1 }, { unique: true });
media_schema.index({ status: 1, queued_at: 1 });
media_schema.index({ status: 1, lease_until: 1 });
media_schema.index({ status: 1, updated_at: 1 });
