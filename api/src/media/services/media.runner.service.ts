import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { MediaProcessorService } from './media.processor.service.js';

const IDLE_MS = 2000;
const RECLAIM_EVERY_MS = 10 * 60 * 1000;

/**
 * Makes the image variants inside the API process, so no separate worker has to run.
 * Claims are leased, so `worker:media` may still run beside it. MEDIA_WORKER_INLINE=false turns this off.
 */
@Injectable()
export class MediaRunnerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(MediaRunnerService.name);
  private timer: NodeJS.Timeout | undefined;
  private stopped = false;
  private last_reclaim = 0;

  constructor(private readonly processor: MediaProcessorService) {}

  onApplicationBootstrap(): void {
    if (process.env.MEDIA_WORKER_INLINE === 'false') return;
    this.schedule(IDLE_MS);
  }

  onApplicationShutdown(): void {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  private schedule(delay_ms: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.run_once(), delay_ms);
    this.timer.unref();
  }

  private async run_once(): Promise<void> {
    let busy = false;
    try {
      if (Date.now() - this.last_reclaim >= RECLAIM_EVERY_MS) {
        this.last_reclaim = Date.now();
        await this.processor.reclaim();
      }
      busy = await this.processor.process_next();
    } catch (error) {
      this.logger.error(error instanceof Error ? error.message : 'unknown error');
    }
    this.schedule(busy ? 0 : IDLE_MS);
  }
}
