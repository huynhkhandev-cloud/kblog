import type { mongo } from 'mongoose';

export interface MigrationContext {
  readonly db: mongo.Db;
  /** Last id the migration finished a batch at, so a stopped run resumes where it left off. */
  readonly checkpoint: string | undefined;
  save_checkpoint(id: string): Promise<void>;
}

export interface Migration {
  /** Immutable, ordered by name: `001-core`, `002-...`. */
  readonly name: string;
  /** Changing a migration that already ran changes this and stops the runner. Bump the name for a new change instead. */
  readonly version: string;
  up(context: MigrationContext): Promise<void>;
}
