import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { MediaModule } from '../media.module.js';

/** Separate process: the HTTP server only accepts tickets, this one makes the WebP variants. */
@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), MongooseModule.forRoot(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/kbog'), MediaModule],
})
export class MediaWorkerModule {}
