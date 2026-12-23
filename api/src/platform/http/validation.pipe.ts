import { BadRequestException, StandardSchemaValidationPipe } from '@nestjs/common';
import type { ApiErrorField } from './api.error.domain.js';

interface Issue {
  readonly message: string;
  readonly path?: readonly (PropertyKey | { readonly key: PropertyKey })[];
}

function to_field(issue: Issue): ApiErrorField {
  const path = (issue.path ?? []).map((part) => String(typeof part === 'object' ? part.key : part)).join('.');
  return { path: path || '(body)', issue: issue.message };
}

/** Schema failures answer 400 with the offending paths, never the submitted values. */
export function create_validation_pipe(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues: readonly Issue[]) =>
      new BadRequestException({ code: 'validation_failed', message: 'The request is not valid.', fields: issues.map(to_field) }),
  });
}
