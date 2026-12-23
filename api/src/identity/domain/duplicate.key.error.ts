/** Raised by a repository when a unique index rejects a write. `key` names the violated constraint. */
export class DuplicateKeyError extends Error {
  constructor(readonly key: string) {
    super(`Duplicate value for ${key}`);
    this.name = 'DuplicateKeyError';
  }
}
