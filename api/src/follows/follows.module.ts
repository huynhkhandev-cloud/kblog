import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { IdentityModule } from '../identity/identity.module.js';
import { PostsModule } from '../posts/posts.module.js';
import { TaxonomyModule } from '../taxonomy/taxonomy.module.js';
import { FollowsController } from './controllers/follows.controller.js';
import { FollowsMongoRepository, FOLLOWS_MODEL } from './repositories/follows.mongo.repository.js';
import { FollowsRepository } from './repositories/follows.repository.js';
import { follow_schema } from './schemas/follow.schema.js';
import { FollowingOverviewService } from './services/following.overview.service.js';
import { FollowsService } from './services/follows.service.js';

@Module({
  imports: [IdentityModule, PostsModule, TaxonomyModule, MongooseModule.forFeature([{ name: FOLLOWS_MODEL, schema: follow_schema }])],
  controllers: [FollowsController],
  providers: [{ provide: FollowsRepository, useClass: FollowsMongoRepository }, FollowsService, FollowingOverviewService],
  exports: [FollowsRepository],
})
export class FollowsModule {}
