import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDisk, type StorageDisk } from '@nestjs/storage';
import { randomBytes } from 'node:crypto';
import { new_uuid_v7 } from '../../platform/id/uuid.v7.util.js';
import { TICKET_TTL_MS, type Media, type MediaType, type VariantSize } from '../domain/media.domain.js';
import { MediaRepository } from '../repositories/media.repository.js';
import { DERIVATIVE_DISK, STAGING_DISK } from '../storage/storage.config.js';

export interface UploadTicket {
  readonly id: string;
  readonly upload_url: string;
  /** Headers the client must send with the PUT, exactly as given. */
  readonly fields: Readonly<Record<string, string>>;
  readonly expires_at: Date;
}

@Injectable()
export class MediaService {
  constructor(
    private readonly media: MediaRepository,
    @InjectDisk(STAGING_DISK) private readonly staging: StorageDisk,
    @InjectDisk(DERIVATIVE_DISK) private readonly derivatives: StorageDisk,
  ) {}

  /** Signs a five-minute upload for exactly this type and size. The object key is random per ticket. */
  async create_ticket(owner_id: string, content_type: MediaType, bytes: number): Promise<UploadTicket> {
    const now = new Date();
    const id = new_uuid_v7();
    const staging_key = `incoming/${id}-${randomBytes(12).toString('hex')}`;
    const expires_at = new Date(now.getTime() + TICKET_TTL_MS);
    await this.media.insert({ _id: id, owner_id, content_type, bytes, staging_key, status: 'pending', attempts: 0, expires_at, created_at: now, updated_at: now });
    const upload = await this.staging.signedUpload(staging_key, { contentType: content_type, contentLength: bytes, expiresIn: TICKET_TTL_MS });
    return { id, upload_url: upload.url, fields: upload.headers, expires_at };
  }

  /** Acknowledges the record whatever its state; queues processing exactly once, after the object has arrived with the declared size. */
  async complete(owner_id: string, id: string): Promise<Media> {
    const current = await this.get_own(owner_id, id);
    if (current.status !== 'pending') return current;
    if (current.expires_at.getTime() < Date.now()) throw new ConflictException({ code: 'upload_expired', message: 'The upload window has closed.' });
    const stored = await this.staging.stat(current.staging_key).catch(() => null);
    if (!stored || stored.size !== current.bytes) throw new ConflictException({ code: 'upload_missing', message: 'Upload the file before completing.' });
    const { media } = await this.media.queue(id, owner_id);
    return media ?? current;
  }

  async get_own(owner_id: string, id: string): Promise<Media> {
    const media = await this.media.find_by_id(id);
    if (!media || media.owner_id !== owner_id) throw new NotFoundException({ code: 'not_found', message: 'No such upload.' });
    return media;
  }

  /** A short-lived link to the small variant, for the owner's preview. */
  async preview_url(media: Media): Promise<string | undefined> {
    const small = media.variants?.find((variant) => variant.size === 'small');
    return media.status === 'ready' && small ? this.derivatives.signedUrl(small.key, { expiresIn: '10m' }) : undefined;
  }

  /** A ready cover owned by `owner_id`, or null. Used when saving and publishing posts. */
  async find_ready_owned(owner_id: string, id: string): Promise<Media | null> {
    const media = await this.media.find_by_id(id);
    return media && media.owner_id === owner_id && media.status === 'ready' ? media : null;
  }

  async find_ready(id: string): Promise<Media | null> {
    const media = await this.media.find_by_id(id);
    return media?.status === 'ready' ? media : null;
  }

  async read_variant(media: Media, size: VariantSize) {
    const variant = media.variants?.find((v) => v.size === size);
    if (!variant) throw new NotFoundException({ code: 'not_found', message: 'No such image.' });
    return this.derivatives.get(variant.key);
  }
}
