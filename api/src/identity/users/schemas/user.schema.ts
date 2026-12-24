import { Schema, type InferSchemaType } from 'mongoose';

export const USER_COLLECTION = 'users';

export const user_schema = new Schema({
  _id: { type: String, required: true },
  email: { type: String, required: true },
  handle: { type: String, required: true },
  display_name: { type: String, required: true },
  password_hash: { type: String },
  role: { type: String, required: true, enum: ['reader', 'author', 'editor', 'admin'] },
  status: { type: String, required: true, enum: ['pending', 'active', 'suspended'] },
  verified_at: { type: Date },
  author_since: { type: Date },
  is_ai: { type: Boolean },
  terms_version: { type: String },
  follow_count: { type: Number, required: true, default: 0 },
  auth_version: { type: Number, required: true, default: 1 },
  version: { type: Number, required: true, default: 1 },
  created_at: { type: Date, required: true },
  updated_at: { type: Date, required: true },
}, { collection: USER_COLLECTION, versionKey: false, timestamps: false });

user_schema.index({ email: 1 }, { unique: true });
user_schema.index({ handle: 1 }, { unique: true });

export type UserDocument = InferSchemaType<typeof user_schema>;
