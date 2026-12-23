import { Global, Module } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { CursorCodec } from './cursor.codec.js';

function cursor_secret(): Buffer {
  const configured = process.env.CURSOR_SECRET;
  if (configured) return Buffer.from(configured, 'base64');
  if (process.env.NODE_ENV === 'production') throw new Error('CURSOR_SECRET is required in production');
  return randomBytes(32); // development: cursors survive only until restart
}

@Global()
@Module({
  providers: [{ provide: CursorCodec, useFactory: () => new CursorCodec(cursor_secret()) }],
  exports: [CursorCodec],
})
export class CursorModule {}
