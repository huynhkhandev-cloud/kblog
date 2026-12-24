import { z } from 'zod';

export const write_request_schema = z.object({
  mode: z.enum(['idea', 'rewrite']),
  format: z.enum(['article', 'post']),
  text: z.string().trim().min(3).max(8000),
  lang: z.enum(['en', 'vi']),
}).strict();

export type WriteRequest = z.infer<typeof write_request_schema>;
