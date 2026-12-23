import { mongoose_options } from '../../platform/database/database.options.js';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { MediaModule } from '../media.module.js';

/** Separate process: the HTTP server only accepts tickets, this one makes the WebP variants. */
@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), MongooseModule.forRoot(mongoose_options().uri as string, mongoose_options()), MediaModule],
})
export class MediaWorkerModule {}
