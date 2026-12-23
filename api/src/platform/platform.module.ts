import { Global, type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { RequestIdMiddleware } from './request/request.id.middleware.js';
import { SecurityHeadersMiddleware } from './request/security.headers.middleware.js';
import { AccessLogMiddleware } from './request/access.log.middleware.js';
import { ApiExceptionFilter } from './http/api.exception.filter.js';
import { create_validation_pipe } from './http/validation.pipe.js';

/** App-wide HTTP behaviour: the documented error body and schema validation. */
@Global()
@Module({
  providers: [
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    { provide: APP_PIPE, useFactory: create_validation_pipe },
  ],
})
export class PlatformModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware, SecurityHeadersMiddleware, AccessLogMiddleware).forRoutes('*path');
  }
}
