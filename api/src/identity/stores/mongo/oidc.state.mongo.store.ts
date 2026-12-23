import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { OidcStateStore, OidcTransaction } from '@nestjs/authentication';
import type { Model } from 'mongoose';
import { OIDC_STATE_COLLECTION } from '../schemas/oidc.state.schema.js';

interface OidcStateRow {
  _id: string;
  provider: string;
  nonce?: string;
  code_verifier: string;
  redirect_to?: string;
  created_at: Date;
  expires_at: Date;
  link?: { user_id: string; session_id: string };
}

export const OIDC_STATE_MODEL = OIDC_STATE_COLLECTION;

@Injectable()
export class OidcStateMongoStore implements OidcStateStore {
  constructor(@InjectModel(OIDC_STATE_MODEL) private readonly model: Model<OidcStateRow>) {}

  async saveOidcState(transaction: OidcTransaction): Promise<void> {
    await this.model.create({
      _id: transaction.state, provider: transaction.provider, nonce: transaction.nonce, code_verifier: transaction.codeVerifier,
      redirect_to: transaction.redirectTo, created_at: transaction.createdAt, expires_at: transaction.expiresAt,
      link: transaction.link && { user_id: transaction.link.userId, session_id: transaction.link.sessionId },
    });
  }

  /** Atomic: the first caller gets the transaction, a replayed callback gets nothing. */
  async consumeOidcState(state: string): Promise<OidcTransaction | undefined> {
    const row = (await this.model.findOneAndDelete({ _id: state }).lean()) as OidcStateRow | null;
    if (!row || row.expires_at <= new Date()) return undefined;
    return {
      state: row._id, provider: row.provider, codeVerifier: row.code_verifier, createdAt: row.created_at, expiresAt: row.expires_at,
      ...(row.nonce && { nonce: row.nonce }), ...(row.redirect_to && { redirectTo: row.redirect_to }),
      ...(row.link && { link: { userId: row.link.user_id, sessionId: row.link.session_id } }),
    };
  }
}
