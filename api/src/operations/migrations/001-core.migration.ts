import type { Migration } from './migration.domain.js';

/** The baseline: collections and indexes are created by `db:indexes`, so there is nothing to backfill yet. */
export const core_migration: Migration = {
  name: '001-core',
  version: '1',
  async up() {
    // Intentionally empty. Later migrations add compatible fields and backfill them in resumable id batches.
  },
};
