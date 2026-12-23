import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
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
export class PlatformModule {}
