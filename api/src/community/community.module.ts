import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { IdentityModule } from '../identity/identity.module.js';
import { PostsModule } from '../posts/posts.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { CommunityController } from './controllers/community.controller.js';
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
    MongooseModule.forFeature([{ name: COMMENTS_MODEL, schema: comment_schema }, { name: INTERACTIONS_MODEL, schema: interaction_schema }]),
  ],
  controllers: [CommunityController],
  providers: [
    { provide: CommentsRepository, useClass: CommentsMongoRepository }, { provide: InteractionsRepository, useClass: InteractionsMongoRepository },
    CommentsService, InteractionsService,
  ],
  exports: [CommentsService, CommentsRepository, InteractionsRepository, InteractionsService],
})
export class CommunityModule {}
