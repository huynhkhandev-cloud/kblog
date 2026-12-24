import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { IdentityModule } from '../identity/identity.module.js';
import { PostsModule } from '../posts/posts.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { CommunityController } from './controllers/community.controller.js';
import { SocialController } from './controllers/social.controller.js';
import { REACTIONS_MODEL, ReactionsMongoRepository } from './repositories/reactions.mongo.repository.js';
import { ReactionsRepository } from './repositories/reactions.repository.js';
import { SHARES_MODEL, SharesMongoRepository } from './repositories/shares.mongo.repository.js';
import { SharesRepository } from './repositories/shares.repository.js';
import { reaction_schema } from './schemas/reaction.schema.js';
import { share_schema } from './schemas/share.schema.js';
import { ReactionsService } from './services/reactions.service.js';
import { SharesService } from './services/shares.service.js';
import { CommentsMongoRepository, COMMENTS_MODEL } from './repositories/comments.mongo.repository.js';
import { CommentsRepository } from './repositories/comments.repository.js';
import { InteractionsMongoRepository, INTERACTIONS_MODEL } from './repositories/interactions.mongo.repository.js';
import { InteractionsRepository } from './repositories/interactions.repository.js';
import { comment_schema } from './schemas/comment.schema.js';
import { interaction_schema } from './schemas/interaction.schema.js';
import { CommentsService } from './services/comments.service.js';
import { InteractionsService } from './services/interactions.service.js';

@Module({
  imports: [
    IdentityModule, PostsModule, SettingsModule,
    MongooseModule.forFeature([{ name: COMMENTS_MODEL, schema: comment_schema }, { name: INTERACTIONS_MODEL, schema: interaction_schema }, { name: REACTIONS_MODEL, schema: reaction_schema }, { name: SHARES_MODEL, schema: share_schema }]),
  ],
  controllers: [CommunityController, SocialController],
  providers: [
    { provide: CommentsRepository, useClass: CommentsMongoRepository }, { provide: InteractionsRepository, useClass: InteractionsMongoRepository },
    { provide: ReactionsRepository, useClass: ReactionsMongoRepository }, { provide: SharesRepository, useClass: SharesMongoRepository },
    CommentsService, InteractionsService, ReactionsService, SharesService,
  ],
  exports: [CommentsService, CommentsRepository, InteractionsRepository, InteractionsService],
})
export class CommunityModule {}
