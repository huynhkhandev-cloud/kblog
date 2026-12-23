import { BadRequestException } from '@nestjs/common';
import { CursorCodec, InvalidCursorError, type CursorPosition, type CursorScope } from './cursor.codec.js';
import type { Page } from './page.domain.js';

export function decode_or_400(codec: CursorCodec, cursor: string | undefined, scope: CursorScope): CursorPosition | undefined {
  if (cursor === undefined) return undefined;
  try {
    return codec.decode(cursor, scope);
  } catch (error) {
    if (error instanceof InvalidCursorError) throw new BadRequestException({ code: 'INVALID_CURSOR', message: 'The cursor is invalid or has expired.' });
    throw error;
  }
}

/** Takes `limit + 1` rows, returns `limit` and a cursor when more remain. */
export function build_page<T>(
  rows: readonly T[], limit: number, codec: CursorCodec, scope: CursorScope, position: (row: T) => CursorPosition,
): Page<T> {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return { items, next_cursor: rows.length > limit && last ? codec.encode(position(last), scope) : null };
}
