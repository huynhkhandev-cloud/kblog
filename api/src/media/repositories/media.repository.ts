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
  /** Failed uploads last touched before `before` whose staged source has not been deleted yet. */
  abstract list_failed_unreclaimed(before: Date, limit: number): Promise<Media[]>;
  /** Ready images created before `before` that nothing has reclaimed, oldest first, after `after_id`. */
  abstract list_ready_unreclaimed(before: Date, after_id: string, limit: number): Promise<Media[]>;
  /** Marks a failed upload as cleaned up. */
  abstract mark_failed_reclaimed(id: string, now: Date): Promise<void>;
  /** ready → failed (`unused`) once, so the cover can no longer be attached. False when it changed meanwhile. */
  abstract retire_ready(id: string, now: Date): Promise<boolean>;
  /** Which of these ids a post still uses as its working or released cover. */
  abstract referenced_by_posts(ids: readonly string[]): Promise<Set<string>>;
  /** Pending uploads past their ticket expiry become failed. */
  abstract expire_pending(now: Date): Promise<number>;
}
