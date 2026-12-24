import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { setTimeout as sleep } from 'node:timers/promises';
import { AI_ACTIONS_COLLECTION } from '../schemas/ai.action.schema.js';
import { AI_CONFIG } from '../config/ai.config.tokens.js';
import type { AiConfig } from '../config/ai.config.js';
import { AiActivityService } from '../services/ai.activity.service.js';
import { AiWorkerModule } from './ai.worker.module.js';

const logger = new Logger('AiWorker');
const app = await NestFactory.createApplicationContext(AiWorkerModule);
app.enableShutdownHooks();
const config = app.get<AiConfig>(AI_CONFIG);
const stop = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => stop.abort());

if (!config.enabled) {
  logger.log('AI_ENABLED is not true; nothing to do');
} else {
  // The unique index is what stops a repeated action, so it must exist even where autoIndex is off.
  await app.get<Connection>(getConnectionToken()).models[AI_ACTIONS_COLLECTION]?.createIndexes();
  const activity = app.get(AiActivityService);
  logger.log(`AI worker started, one pass every ${config.tick_seconds}s`);
  while (!stop.signal.aborted) {
    try {
      await activity.tick();
    } catch (error) {
      logger.error(error instanceof Error ? error.message : 'unknown error');
    }
    await sleep(config.tick_seconds * 1000, undefined, { signal: stop.signal }).catch(() => undefined);
  }
}
await app.close();
