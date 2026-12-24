import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { AI_CONFIG } from '../config/ai.config.tokens.js';
import type { AiConfig } from '../config/ai.config.js';
import { AI_ACTIONS_COLLECTION } from '../schemas/ai.action.schema.js';
import { AiActivityService } from './ai.activity.service.js';

/** Runs the AI writer inside the API process. Does nothing unless AI_ENABLED=true. */
@Injectable()
export class AiRunnerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(AiRunnerService.name);
  private timer: NodeJS.Timeout | undefined;
  private stopped = false;

  constructor(
    @Inject(AI_CONFIG) private readonly config: AiConfig,
    private readonly activity: AiActivityService,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.config.enabled) return;
    this.logger.log(`AI writer on, one pass every ${this.config.tick_seconds}s`);
    // Not awaited: the API must be ready to serve while the first pass runs.
    void this.start();
  }

  onApplicationShutdown(): void {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  private async start(): Promise<void> {
    try {
      // The unique index is what stops a repeated action, so it must exist even where autoIndex is off.
      await this.connection.models[AI_ACTIONS_COLLECTION]?.createIndexes();
    } catch (error) {
      this.logger.error(`AI writer not started: ${error instanceof Error ? error.message : 'unknown error'}`);
      return;
    }
    this.schedule(5_000);
  }

  private schedule(delay_ms: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.run_once(), delay_ms);
    this.timer.unref();
  }

  private async run_once(): Promise<void> {
    try {
      await this.activity.tick();
    } catch (error) {
      this.logger.error(error instanceof Error ? error.message : 'unknown error');
    }
    this.schedule(this.config.tick_seconds * 1000);
  }
}
