import { Injectable } from '@nestjs/common';
import { AuthenticationStorage } from '@nestjs/authentication';
import { EmailTokenMongoStore } from '../../stores/mongo/email.token.mongo.store.js';
import { OidcStateMongoStore } from '../../stores/mongo/oidc.state.mongo.store.js';
import { SessionMongoStore } from '../../stores/mongo/session.mongo.store.js';

/** Replaces the in-memory stores before the authentication module locks its storage at startup. */
@Injectable()
export class StorageRegistrar {
  constructor(storage: AuthenticationStorage, sessions: SessionMongoStore, oidc_states: OidcStateMongoStore, email_tokens: EmailTokenMongoStore) {
    storage.registerSource({ sessions, oidcStates: oidc_states, emailTokens: email_tokens });
  }
}
