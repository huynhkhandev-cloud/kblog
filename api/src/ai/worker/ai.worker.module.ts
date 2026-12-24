import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { mongo_uri, mongoose_options } from '../../platform/database/database.options.js';
import { AiModule } from '../ai.module.js';

/** Separate process: the HTTP server never calls the model. */
@Module({ imports: [ConfigModule.forRoot({ isGlobal: true }), MongooseModule.forRoot(mongo_uri(), mongoose_options()), AiModule] })
export class AiWorkerModule {}
