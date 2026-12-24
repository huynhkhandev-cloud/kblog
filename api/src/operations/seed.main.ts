import { new_uuid_v7 } from '../platform/id/uuid.v7.util.js';
import { close_database, open_database } from './operations.connection.js';

/** Insert-if-absent: running it again keeps any edits made since. The settings singleton seeds itself when the API starts. */
const db = await open_database();
const now = new Date();
const result = await db.collection<{ _id: string }>('terms').updateOne(
  { kind: 'category', slug: 'general' },
  { $setOnInsert: { _id: new_uuid_v7(), kind: 'category', slug: 'general', name: 'General', status: 'active', version: 1, created_at: now, updated_at: now } },
  { upsert: true },
);
process.stdout.write(result.upsertedCount > 0 ? 'created the General category\n' : 'General category already present\n');
await close_database();
