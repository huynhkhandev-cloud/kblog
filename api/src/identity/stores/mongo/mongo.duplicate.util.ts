import { DuplicateKeyError } from '../../domain/duplicate.key.error.js';

interface MongoWriteError {
  readonly code?: number;
  readonly keyPattern?: Readonly<Record<string, unknown>>;
}

/** Translates a Mongo unique-index violation (code 11000) into a `DuplicateKeyError` named by `keys`. */
export function rethrow_duplicate(error: unknown, keys: Readonly<Record<string, string>>): never {
  const failure = error as MongoWriteError | null;
  if (failure?.code === 11000) {
    const fields = Object.keys(failure.keyPattern ?? {});
    const name = Object.entries(keys).find(([signature]) => signature.split('+').every((field) => fields.includes(field)))?.[1];
    throw new DuplicateKeyError(name ?? fields.join('+'));
  }
  throw error;
}
