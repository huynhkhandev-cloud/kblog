import { Schema, type InferSchemaType } from 'mongoose';

export const IDENTITY_COLLECTION = 'auth_identities';

export const identity_schema = new Schema({
  _id: { type: String, required: true },
  user_id: { type: String, required: true },
  provider: { type: String, required: true, enum: ['google', 'facebook', 'kauth'] },
  subject: { type: String, required: true },
  email: { type: String },
  display_name: { type: String },
  created_at: { type: Date, required: true },
}, { collection: IDENTITY_COLLECTION, versionKey: false, timestamps: false });

identity_schema.index({ provider: 1, subject: 1 }, { unique: true });
identity_schema.index({ user_id: 1, provider: 1 }, { unique: true });

export type IdentityDocument = InferSchemaType<typeof identity_schema>;
