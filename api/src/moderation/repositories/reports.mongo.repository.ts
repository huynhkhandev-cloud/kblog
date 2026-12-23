import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { Report, ReportTarget } from '../domain/report.domain.js';
import { REPORTS_COLLECTION } from '../schemas/report.schema.js';
import { ReportsRepository, type ReportFilter } from './reports.repository.js';

export const REPORTS_MODEL = REPORTS_COLLECTION;

@Injectable()
export class ReportsMongoRepository extends ReportsRepository {
  constructor(@InjectModel(REPORTS_MODEL) private readonly model: Model<Report>) {
    super();
  }

  async open_case(report: Report): Promise<{ report: Report; created: boolean }> {
    const key = { reporter_id: report.reporter_id, target_type: report.target_type, target_id: report.target_id, status: 'open' as const };
    const upsert = () => this.model.findOneAndUpdate(key, { $setOnInsert: report }, { upsert: true, returnDocument: 'after' }).lean();
    let stored: unknown;
    try {
      stored = await upsert();
    } catch (error) {
      // Two simultaneous first reports race on the unique open-case index; the loser reads the winner.
      if ((error as { code?: number }).code !== 11000) throw error;
      stored = await this.model.findOne(key).lean();
    }
    const found = stored as Report;
    return { report: found, created: found._id === report._id };
  }

  async find_by_id(id: string): Promise<Report | null> {
    return (await this.model.findById(id).lean()) as Report | null;
  }

  async find(filter: ReportFilter): Promise<readonly Report[]> {
    const before = filter.before;
    const query: Record<string, unknown> = {
      status: filter.status,
      ...(before && { $or: [{ created_at: { $lt: before.t } }, { created_at: before.t, _id: { $lt: before.i } }] }),
    };
    return (await this.model.find(query).sort({ created_at: -1, _id: -1 }).limit(filter.limit + 1).lean()) as Report[];
  }

  async close(id: string, version: number, status: 'resolved' | 'dismissed', resolution: string, closed_by: string): Promise<Report | null> {
    return (await this.model.findOneAndUpdate(
      { _id: id, version, status: 'open' }, { $set: { status, resolution, closed_by, closed_at: new Date() }, $inc: { version: 1 } }, { returnDocument: 'after' },
    ).lean()) as Report | null;
  }

  async find_open_for(target_type: ReportTarget, target_id: string): Promise<readonly Report[]> {
    return (await this.model.find({ target_type, target_id, status: 'open' }).lean()) as Report[];
  }
}
