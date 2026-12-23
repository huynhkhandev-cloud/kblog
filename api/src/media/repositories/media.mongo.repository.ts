import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { Media, Variant } from '../domain/media.domain.js';
import { MEDIA_COLLECTION } from '../schemas/media.schema.js';
import { MediaRepository } from './media.repository.js';

export const MEDIA_MODEL = MEDIA_COLLECTION;

@Injectable()
export class MediaMongoRepository extends MediaRepository {
  constructor(@InjectModel(MEDIA_MODEL) private readonly model: Model<Media>) {
    super();
  }

  async insert(media: Media): Promise<void> {
    await this.model.create(media);
  }

  async find_by_id(id: string): Promise<Media | null> {
    return (await this.model.findById(id).lean()) as Media | null;
  }

  async queue(id: string, owner_id: string): Promise<{ media: Media | null; queued: boolean }> {
    const now = new Date();
    const queued = (await this.model.findOneAndUpdate(
      { _id: id, owner_id, status: 'pending', expires_at: { $gt: now } }, { $set: { status: 'queued', queued_at: now, updated_at: now } }, { returnDocument: 'after' },
    ).lean()) as Media | null;
    if (queued) return { media: queued, queued: true };
    const current = (await this.model.findOne({ _id: id, owner_id }).lean()) as Media | null;
    return { media: current, queued: false };
  }

  async claim(lease_id: string, now: Date, lease_until: Date): Promise<Media | null> {
    return (await this.model.findOneAndUpdate(
      { $or: [{ status: 'queued' }, { status: 'processing', lease_until: { $lt: now } }] },
      { $set: { status: 'processing', lease_id, lease_until, updated_at: now }, $inc: { attempts: 1 } },
      { sort: { queued_at: 1 }, returnDocument: 'after' },
    ).lean()) as Media | null;
  }

  async finish_ready(id: string, lease_id: string, variants: readonly Variant[]): Promise<boolean> {
    const result = await this.model.updateOne(
      { _id: id, lease_id, status: 'processing' },
      { $set: { status: 'ready', variants: [...variants], updated_at: new Date() }, $unset: { lease_id: 1, lease_until: 1, failure_code: 1 } },
    );
    return result.modifiedCount === 1;
  }

  async finish_failed(id: string, lease_id: string, failure_code: string, retry: boolean): Promise<boolean> {
    const now = new Date();
    const next = retry
      ? { $set: { status: 'queued', queued_at: now, updated_at: now }, $unset: { lease_id: 1, lease_until: 1 } }
      : { $set: { status: 'failed', failure_code, updated_at: now }, $unset: { lease_id: 1, lease_until: 1 } };
    return (await this.model.updateOne({ _id: id, lease_id, status: 'processing' }, next)).modifiedCount === 1;
  }

  async expire_pending(now: Date): Promise<number> {
    const result = await this.model.updateMany(
      { status: 'pending', expires_at: { $lt: now } }, { $set: { status: 'failed', failure_code: 'upload_expired', updated_at: now } },
    );
    return result.modifiedCount;
  }
}
