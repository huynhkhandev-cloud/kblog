import { createHash } from 'node:crypto';
import { hostname } from 'node:os';
import { close_database, open_database } from './operations.connection.js';
import { MIGRATIONS } from './migrations/migrations.registry.js';

const LEASE_MS = 10 * 60 * 1000;

interface Row {
  _id: string;
  checksum: string;
  state: 'running' | 'done' | 'failed';
  checkpoint?: string;
  lease_until: Date;
  owner: string;
  updated_at: Date;
}

/**
 * Release step. Claims each migration by name, refuses to continue when a recorded checksum differs,
 * and resumes a failed or expired one from its checkpoint. A lease keeps two runners from sharing a migration.
 */
const db = await open_database();
const rows = db.collection<Row>('migrations');
const owner = `${hostname()}-${process.pid}`;

for (const migration of MIGRATIONS) {
  const checksum = createHash('sha256').update(`${migration.name}:${migration.version}:${migration.up.toString()}`).digest('hex');
  const now = new Date();
  const existing = await rows.findOne({ _id: migration.name });
  if (existing && existing.checksum !== checksum) throw new Error(`migration ${migration.name} changed after it was recorded`);
  if (existing?.state === 'done') continue;

  const claimed = existing
    ? await rows.findOneAndUpdate(
      { _id: migration.name, checksum, $or: [{ state: 'failed' }, { lease_until: { $lt: now } }] },
      { $set: { state: 'running', owner, lease_until: new Date(now.getTime() + LEASE_MS), updated_at: now } },
      { returnDocument: 'after' },
    )
    : await rows.insertOne({ _id: migration.name, checksum, state: 'running', lease_until: new Date(now.getTime() + LEASE_MS), owner, updated_at: now })
      .then(() => rows.findOne({ _id: migration.name }))
      .catch(() => null);
  if (!claimed) throw new Error(`migration ${migration.name} is held by another runner`);

  try {
    await migration.up({
      db,
      checkpoint: claimed.checkpoint,
      save_checkpoint: async (id) => {
        await rows.updateOne({ _id: migration.name, owner }, { $set: { checkpoint: id, lease_until: new Date(Date.now() + LEASE_MS), updated_at: new Date() } });
      },
    });
    await rows.updateOne({ _id: migration.name, owner }, { $set: { state: 'done', updated_at: new Date() } });
    process.stdout.write(`applied ${migration.name}\n`);
  } catch (error) {
    await rows.updateOne({ _id: migration.name, owner }, { $set: { state: 'failed', updated_at: new Date() } });
    throw error;
  }
}
process.stdout.write('migrations up to date\n');
await close_database();
