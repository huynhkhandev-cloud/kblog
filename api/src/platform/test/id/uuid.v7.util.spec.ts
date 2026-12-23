import { describe, expect, it } from 'vitest';
import { create_uuid_v7_generator, new_uuid_v7, uuid_v7_timestamp } from '../../id/uuid.v7.util.js';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function clock_of(...values: number[]): () => number {
  let index = 0;
  return () => values[Math.min(index++, values.length - 1)]!;
}

describe('new_uuid_v7', () => {
  it('returns a lowercase RFC 9562 version 7 UUID stamped with the current time', () => {
    const before = Date.now();
    const id = new_uuid_v7();

    expect(id).toMatch(UUID_V7);
    expect(uuid_v7_timestamp(id)).toBeGreaterThanOrEqual(before);
  });
});

describe('create_uuid_v7_generator', () => {
  it('embeds the clock reading in the first 48 bits', () => {
    const at = Date.UTC(2026, 11, 23, 9, 30, 15, 123);

    expect(uuid_v7_timestamp(create_uuid_v7_generator(() => at)())).toBe(at);
  });

  it('sorts by creation time across milliseconds', () => {
    const next = create_uuid_v7_generator(clock_of(1000, 2000, 3000));
    const ids = [next(), next(), next()];

    expect([...ids].reverse().sort()).toEqual(ids);
  });

  it('keeps ids from one millisecond unique and increasing, even past the 12-bit counter', () => {
    const next = create_uuid_v7_generator(() => 1_800_000_000_000);
    const ids = Array.from({ length: 5000 }, next);

    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(ids);
    for (const id of ids) expect(id).toMatch(UUID_V7);
  });

  it('never moves backwards when the clock does', () => {
    const next = create_uuid_v7_generator(clock_of(2_000_000_000_000, 1_000_000_000_000));
    const first = next();
    const second = next();

    expect(second > first).toBe(true);
  });

  it.each([-1, 2 ** 48, 1.5, Number.NaN])('rejects the clock reading %s', (reading) => {
    expect(() => create_uuid_v7_generator(() => reading)()).toThrow(RangeError);
  });
});

describe('uuid_v7_timestamp', () => {
  it('rejects a value that is not a version 7 UUID', () => {
    expect(() => uuid_v7_timestamp('f47ac10b-58cc-4372-a567-0e02b2c3d479')).toThrow(TypeError);
  });
});
