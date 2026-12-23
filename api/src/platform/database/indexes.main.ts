import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { AppModule } from '../../app.module.js';

/** Release step: builds every declared index without dropping any existing one. */
const logger = new Logger('Indexes');
const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn', 'log'] });
const connection = app.get<Connection>(getConnectionToken());
for (const model of Object.values(connection.models)) {
  await model.createIndexes();
  logger.log(`indexes ready on ${model.collection.name}`);
}
await app.close();
