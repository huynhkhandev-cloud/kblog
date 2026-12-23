import { z } from 'zod';

const version = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);

export const settings_change_schema = z.object({
  site_name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().min(1).max(240).optional(),
  registration_open: z.boolean().optional(),
  comments_open: z.boolean().optional(),
  version,
  reason: z.string().trim().min(1).max(500),
}).strict().refine((value) => Object.keys(value).length >= 3, { message: 'Supply at least one setting to change.' });

export type SettingsChangeBody = z.infer<typeof settings_change_schema>;
