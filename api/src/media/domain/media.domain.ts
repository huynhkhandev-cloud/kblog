export const MEDIA_STATUSES = ['pending', 'queued', 'processing', 'ready', 'failed'] as const;
export type MediaStatus = (typeof MEDIA_STATUSES)[number];
export const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];

export const MAX_MEDIA_BYTES = 5_242_880;
export const MAX_ATTEMPTS = 3;
export const TICKET_TTL_MS = 5 * 60 * 1000;
export const LEASE_MS = 2 * 60 * 1000;
export const FAILED_RETENTION_MS = 24 * 60 * 60 * 1000;
export const UNUSED_READY_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
export const RECLAIM_BATCH = 100;
export const VARIANT_WIDTHS = { small: 480, large: 1600 } as const;

export type VariantSize = keyof typeof VARIANT_WIDTHS;

export interface Variant {
  readonly size: VariantSize;
  readonly key: string;
  readonly width: number;
  readonly height: number;
}

export interface Media {
  readonly _id: string;
  readonly owner_id: string;
  readonly content_type: MediaType;
  readonly bytes: number;
  readonly staging_key: string;
  readonly status: MediaStatus;
  readonly attempts: number;
  readonly expires_at: Date;
  readonly queued_at?: Date;
  readonly lease_until?: Date;
  readonly lease_id?: string;
  readonly variants?: readonly Variant[];
  readonly failure_code?: string;
  readonly reclaimed_at?: Date;
  readonly created_at: Date;
  readonly updated_at: Date;
}
