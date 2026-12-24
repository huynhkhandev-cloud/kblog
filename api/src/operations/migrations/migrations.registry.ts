import { core_migration } from './001-core.migration.js';
import type { Migration } from './migration.domain.js';

/** Ordered by name. Append only: never edit or reorder one that has run. */
export const MIGRATIONS: readonly Migration[] = [core_migration];
