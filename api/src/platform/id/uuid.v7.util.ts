import { randomBytes } from 'node:crypto';

const MAX_TIMESTAMP = 2 ** 48 - 1;
const MAX_SEQUENCE = 0xfff;
const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export type MillisecondClock = () => number;

function format(bytes: Uint8Array): string {
  const hex = Buffer.from(bytes).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function assert_timestamp(value: number): void {
  if (!Number.isInteger(value) || value < 0 || value > MAX_TIMESTAMP) {
    throw new RangeError('A UUID v7 timestamp is an integer of 48 bits');
  }
}

/**
 * RFC 9562 UUID v7 generator: 48-bit Unix milliseconds, then a 12-bit counter that keeps ids
 * from one millisecond ordered, then 62 random bits. A clock that stalls or steps backwards
 * never produces a smaller id; an exhausted counter borrows the next millisecond.
 */
export function create_uuid_v7_generator(now: MillisecondClock = Date.now): () => string {
  let last_ms = -1;
  let sequence = 0;
  return () => {
    let ms = now();
    assert_timestamp(ms);
    if (ms > last_ms) {
      sequence = randomBytes(2).readUInt16BE() & 0x1ff; // headroom for 3,500+ ids in this millisecond
    } else {
      ms = last_ms;
      sequence += 1;
      if (sequence > MAX_SEQUENCE) {
        ms += 1;
        sequence = 0;
        assert_timestamp(ms);
      }
    }
    last_ms = ms;
    const bytes = randomBytes(16);
    bytes.writeUIntBE(ms, 0, 6);
    bytes[6] = 0x70 | (sequence >> 8);
    bytes[7] = sequence & 0xff;
    bytes[8] = (bytes[8]! & 0x3f) | 0x80;
    return format(bytes);
  };
}

const next_uuid_v7 = create_uuid_v7_generator();

/** A new time-ordered identifier. Never use UUID v4 for records. */
export function new_uuid_v7(): string {
  return next_uuid_v7();
}

export function uuid_v7_timestamp(id: string): number {
  if (!UUID_V7.test(id)) throw new TypeError('Not a UUID v7');
  return Number.parseInt(id.replace(/-/g, '').slice(0, 12), 16);
}

export function is_uuid_v7(value: unknown): value is string {
  return typeof value === 'string' && UUID_V7.test(value);
}
