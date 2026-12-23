import { Schema } from 'mongoose';
import { REPORT_REASONS, REPORT_STATUSES, REPORT_TARGETS } from '../domain/report.domain.js';

export const REPORTS_COLLECTION = 'reports';

export const report_schema = new Schema({
  _id: { type: String, required: true },
  reporter_id: { type: String, required: true },
  target_type: { type: String, required: true, enum: REPORT_TARGETS },
  target_id: { type: String, required: true },
  reason: { type: String, required: true, enum: REPORT_REASONS },
  detail: { type: String, maxlength: 500 },
  status: { type: String, required: true, enum: REPORT_STATUSES },
  version: { type: Number, required: true },
  created_at: { type: Date, required: true },
  closed_at: { type: Date },
  closed_by: { type: String },
  resolution: { type: String, maxlength: 500 },
}, { collection: REPORTS_COLLECTION, versionKey: false, timestamps: false });

report_schema.index({ reporter_id: 1, target_type: 1, target_id: 1 }, { unique: true, partialFilterExpression: { status: 'open' } });
report_schema.index({ status: 1, created_at: -1, _id: -1 });
report_schema.index({ created_at: 1 });
report_schema.index({ closed_at: 1 });
