import type { Media, Variant } from '../domain/media.domain.js';

export abstract class MediaRepository {
  abstract insert(media: Media): Promise<void>;
  abstract find_by_id(id: string): Promise<Media | null>;
  /** pending → queued once. Returns the record whatever its state, and whether this call queued it. */
  abstract queue(id: string, owner_id: string): Promise<{ media: Media | null; queued: boolean }>;
  /** Claims the oldest queued item, or one whose lease lapsed, under a fresh lease id. */
  abstract claim(lease_id: string, now: Date, lease_until: Date): Promise<Media | null>;
  abstract finish_ready(id: string, lease_id: string, variants: readonly Variant[]): Promise<boolean>;
  /** Records a failed attempt: requeues while attempts remain, otherwise fails permanently with `failure_code`. */
  abstract finish_failed(id: string, lease_id: string, failure_code: string, retry: boolean): Promise<boolean>;
  /** Pending uploads past their ticket expiry become failed. */
  abstract expire_pending(now: Date): Promise<number>;
}
