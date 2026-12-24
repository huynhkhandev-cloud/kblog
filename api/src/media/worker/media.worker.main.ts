import { Logger } from '@nestjs/common';
process.env.MEDIA_WORKER_INLINE = 'false';
import { NestFactory } from '@nestjs/core';
import { setTimeout as sleep } from 'node:timers/promises';
import { MediaProcessorService } from '../services/media.processor.service.js';
import { MediaWorkerModule } from './media.worker.module.js';

const IDLE_MS = 2000;
const RECLAIM_EVERY_MS = 10 * 60 * 1000;
const logger = new Logger('MediaWorker');

const app = await NestFactory.createApplicationContext(MediaWorkerModule);
app.enableShutdownHooks();
const processor = app.get(MediaProcessorService);
const stop = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => stop.abort());

logger.log('Media worker started');
let last_reclaim = 0;
while (!stop.signal.aborted) {
  try {
    if (Date.now() - last_reclaim >= RECLAIM_EVERY_MS) {
      last_reclaim = Date.now();
      await processor.reclaim();
    }
    if (await processor.process_next()) continue;
  } catch (error) {
    logger.error(error instanceof Error ? error.message : 'unknown error');
  }
  await sleep(IDLE_MS, undefined, { signal: stop.signal }).catch(() => undefined);
}
await app.close();
