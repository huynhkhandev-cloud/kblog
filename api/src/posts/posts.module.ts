import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MediaModule } from '../media/media.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { TaxonomyModule } from '../taxonomy/taxonomy.module.js';
import { PostsController } from './controllers/posts.controller.js';
import { PostViewMapper } from './mappers/post.view.mapper.js';
import { PostsMongoRepository, POSTS_MODEL } from './repositories/posts.mongo.repository.js';
import { PostsRepository } from './repositories/posts.repository.js';
import { post_schema } from './schemas/post.schema.js';
import { PostsService } from './services/posts.service.js';

@Module({
  imports: [MediaModule, IdentityModule, TaxonomyModule, MongooseModule.forFeature([{ name: POSTS_MODEL, schema: post_schema }])],
  controllers: [PostsController],
  providers: [{ provide: PostsRepository, useClass: PostsMongoRepository }, PostsService, PostViewMapper],
  exports: [PostsService, PostsRepository, PostViewMapper],
})
export class PostsModule {}
