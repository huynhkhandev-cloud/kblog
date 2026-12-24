import { core_migration } from './001-core.migration.js';
import { rerender_live_posts_migration } from './002-rerender-live-posts.migration.js';
import type { Migration } from './migration.domain.js';

/** Ordered by name. Append only: never edit or reorder one that has run. */
export const MIGRATIONS: readonly Migration[] = [core_migration, rerender_live_posts_migration];
