import { Injectable, Logger } from '@nestjs/common';
import { InjectDisk, type StorageDisk } from '@nestjs/storage';
import sharp from 'sharp';
import { new_uuid_v7 } from '../../platform/id/uuid.v7.util.js';
import { FAILED_RETENTION_MS, LEASE_MS, MAX_ATTEMPTS, RECLAIM_BATCH, UNUSED_READY_RETENTION_MS, VARIANT_WIDTHS, type Media, type Variant, type VariantSize } from '../domain/media.domain.js';
import { MediaRepository } from '../repositories/media.repository.js';
import { DERIVATIVE_DISK, STAGING_DISK } from '../storage/storage.config.js';

const MAX_PIXELS = 50_000_000;
const MAX_RECLAIM_PAGES = 5;
const SIZES = Object.keys(VARIANT_WIDTHS) as VariantSize[];

/** Turns one staged upload into two WebP variants, never upscaling, with metadata stripped. */
@Injectable()
export class MediaProcessorService {
  private readonly logger = new Logger(MediaProcessorService.name);

  constructor(
    private readonly media: MediaRepository,
    @InjectDisk(STAGING_DISK) private readonly staging: StorageDisk,
    @InjectDisk(DERIVATIVE_DISK) private readonly derivatives: StorageDisk,
  ) {}

  /** Claims and processes one item. Returns false when nothing was waiting. */
  async process_next(): Promise<boolean> {
    const now = new Date();
    await this.media.expire_pending(now);
    const lease_id = new_uuid_v7();
    const item = await this.media.claim(lease_id, now, new Date(now.getTime() + LEASE_MS));
    if (!item) return false;
    try {
      await this.media.finish_ready(item._id, lease_id, await this.render(item));
      await this.staging.delete(item.staging_key);
    } catch (error) {
      const permanent = error instanceof InvalidImageError;
      this.logger.warn(`media ${item._id} attempt ${item.attempts} failed: ${error instanceof Error ? error.message : 'unknown'}`);
      await this.media.finish_failed(item._id, lease_id, permanent ? error.code : 'processing_failed', !permanent && item.attempts < MAX_ATTEMPTS);
    }
    return true;
  }

  /**
   * Removes what nothing can reach any more: staged sources of failed uploads after a day, and variants of
   * ready images that no post uses after a week. Bounded per call; safe to repeat.
   */
  async reclaim(now: Date = new Date()): Promise<{ staged: number; images: number }> {
    let staged = 0;
    for (const item of await this.media.list_failed_unreclaimed(new Date(now.getTime() - FAILED_RETENTION_MS), RECLAIM_BATCH)) {
      await this.staging.delete(item.staging_key);
      await this.media.mark_failed_reclaimed(item._id, now);
      staged += 1;
    }
    let images = 0;
    let after = '';
    // Images still in use stay unreclaimed, so walk past them by id instead of re-reading the same first page.
    for (let page = 0; page < MAX_RECLAIM_PAGES; page++) {
      const idle = await this.media.list_ready_unreclaimed(new Date(now.getTime() - UNUSED_READY_RETENTION_MS), after, RECLAIM_BATCH);
      if (idle.length === 0) break;
      const used = await this.media.referenced_by_posts(idle.map((item) => item._id));
      for (const item of idle) {
        if (used.has(item._id) || !(await this.media.retire_ready(item._id, now))) continue;
        await this.derivatives.delete((item.variants ?? []).map((variant) => variant.key));
        images += 1;
      }
      after = idle[idle.length - 1]!._id;
      if (idle.length < RECLAIM_BATCH) break;
    }
    if (staged + images > 0) this.logger.log(`reclaimed ${staged} staged uploads and ${images} unused images`);
    return { staged, images };
  }

  private async render(item: Media): Promise<Variant[]> {
    const source = await this.staging.getBuffer(item.staging_key);
    const probe = await sharp(source, { limitInputPixels: MAX_PIXELS }).metadata().catch(() => {
      throw new InvalidImageError('not_an_image');
    });
    if (!probe.width || !probe.height || !['jpeg', 'png', 'webp'].includes(probe.format ?? '')) throw new InvalidImageError('unsupported_image');
    const variants: Variant[] = [];
    for (const size of SIZES) {
      const { data, info } = await sharp(source, { limitInputPixels: MAX_PIXELS }).rotate()
        .resize({ width: VARIANT_WIDTHS[size], withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
      const key = `${item._id}/${size === 'small' ? 's' : 'l'}.webp`;
      await this.derivatives.put(key, data, { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' });
      variants.push({ size, key, width: info.width, height: info.height });
    }
    return variants;
  }
}

class InvalidImageError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}
