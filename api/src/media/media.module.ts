import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { StorageModule } from '@nestjs/storage';
import { FilesController } from './controllers/files.controller.js';
import { MediaController } from './controllers/media.controller.js';
import { MediaMongoRepository, MEDIA_MODEL } from './repositories/media.mongo.repository.js';
import { MediaRepository } from './repositories/media.repository.js';
import { media_schema } from './schemas/media.schema.js';
import { MediaProcessorService } from './services/media.processor.service.js';
import { MediaRunnerService } from './services/media.runner.service.js';
import { MediaService } from './services/media.service.js';
import { create_storage_options } from './storage/storage.config.js';

@Module({
  imports: [StorageModule.forRoot(create_storage_options()), MongooseModule.forFeature([{ name: MEDIA_MODEL, schema: media_schema }])],
  controllers: [MediaController, FilesController],
  providers: [{ provide: MediaRepository, useClass: MediaMongoRepository }, MediaService, MediaProcessorService, MediaRunnerService],
  exports: [MediaService, MediaProcessorService],
})
export class MediaModule {}
