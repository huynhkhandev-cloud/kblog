import { Schema } from 'mongoose';

export const SETTINGS_COLLECTION = 'settings';

export const settings_schema = new Schema({
  _id: { type: String, required: true },
  site_name: { type: String, required: true, maxlength: 80 },
  description: { type: String, required: true, maxlength: 240 },
  registration_open: { type: Boolean, required: true },
  comments_open: { type: Boolean, required: true },
  version: { type: Number, required: true },
  access_revision: { type: Number, required: true },
  updated_at: { type: Date, required: true },
}, { collection: SETTINGS_COLLECTION, versionKey: false, timestamps: false });
