import { Schema, type InferSchemaType } from 'mongoose';

export const MAIL_JOB_COLLECTION = 'mail_jobs';

export const mail_job_schema = new Schema({
  _id: { type: String, required: true },
  event_id: { type: String, required: true },
  type: { type: String, required: true },
  payload: { type: String, required: true },
  status: { type: String, required: true, enum: ['pending', 'processing', 'sent', 'dead'] },
  attempts: { type: Number, required: true, default: 0 },
  next_attempt_at: { type: Date, required: true },
  lease_owner: { type: String },
  lease_until: { type: Date },
  sent_at: { type: Date },
  created_at: { type: Date, required: true },
  purge_at: { type: Date, required: true },
}, { collection: MAIL_JOB_COLLECTION, versionKey: false, timestamps: false });

mail_job_schema.index({ status: 1, next_attempt_at: 1 });
mail_job_schema.index({ status: 1, lease_until: 1 });
mail_job_schema.index({ purge_at: 1 }, { expireAfterSeconds: 0 });

export type MailJobDocument = InferSchemaType<typeof mail_job_schema>;
