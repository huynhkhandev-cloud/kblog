import type { Interaction, InteractionKind } from '../domain/interaction.domain.js';

export abstract class InteractionsRepository {
  /** Returns true only when the edge was newly created. */
  abstract add(interaction: Interaction): Promise<boolean>;
  /** Returns true only when an edge was actually removed. */
  abstract remove(user_id: string, post_id: string, kind: InteractionKind): Promise<boolean>;
  abstract has(user_id: string, post_id: string, kind: InteractionKind): Promise<boolean>;
}
