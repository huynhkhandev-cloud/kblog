import type { AiActionKind } from '../domain/ai.action.domain.js';

export abstract class AiActionsRepository {
  /** True when this call recorded the action; false when it was already recorded. */
  abstract claim(kind: AiActionKind, key: string, at: Date): Promise<boolean>;
  /** Forgets a claim whose work failed, so a later tick can try again. */
  abstract release(kind: AiActionKind, key: string): Promise<void>;
  abstract count_since(kind: AiActionKind, since: Date): Promise<number>;
  abstract latest_at(kind: AiActionKind): Promise<Date | null>;
}
