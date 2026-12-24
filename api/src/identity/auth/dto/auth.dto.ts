import { z } from 'zod';

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const password = z.string().min(12).max(128);
const handle = z.string().regex(/^[a-z0-9_]{3,30}$/);

export const register_schema = z.object({ email, handle, password, display_name: z.string().trim().min(1).max(80) }).strict();
export const login_schema = z.object({ email, password }).strict();
export const email_only_schema = z.object({ email }).strict();
export const token_schema = z.object({ token: z.string().min(32).max(256) }).strict();
export const password_reset_confirm_schema = z.object({ token: z.string().min(32).max(256), password }).strict();

export const enrollment_schema = z.object({ terms_version: z.literal('v1') }).strict();

export const profile_patch_schema = z.object({ display_name: z.string().trim().min(1).max(80) }).strict();
export const password_change_schema = z.object({ current_password: z.string().min(1).max(128), new_password: password }).strict();
