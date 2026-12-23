import { z } from 'zod';
import { MAX_MEDIA_BYTES, MEDIA_TYPES } from '../domain/media.domain.js';

export const upload_request_schema = z.object({
  content_type: z.enum(MEDIA_TYPES),
  bytes: z.number().int().min(1).max(MAX_MEDIA_BYTES),
}).strict();

export const media_id_schema = z.string().min(1).max(64);
export type UploadRequestBody = z.infer<typeof upload_request_schema>;
