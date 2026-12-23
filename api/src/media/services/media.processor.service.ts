import { Injectable, Logger } from '@nestjs/common';
import { InjectDisk, type StorageDisk } from '@nestjs/storage';
import sharp from 'sharp';
import { new_uuid_v7 } from '../../platform/id/uuid.v7.util.js';
import { LEASE_MS, MAX_ATTEMPTS, VARIANT_WIDTHS, type Media, type Variant, type VariantSize } from '../domain/media.domain.js';
import { MediaRepository } from '../repositories/media.repository.js';
import { DERIVATIVE_DISK, STAGING_DISK } from '../storage/storage.config.js';

const MAX_PIXELS = 50_000_000;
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
