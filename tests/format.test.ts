import { describe, expect, it } from 'vitest';
import { duration } from '../src/lib/format';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('duration', () => {
  it('rounds up into the next unit rather than showing 60 of the small one', () => {
    expect(duration(59 * MINUTE + 40_000)).toBe('1h');
    expect(duration(HOUR + 59 * MINUTE + 40_000)).toBe('2h');
    expect(duration(DAY + 23 * HOUR + 40 * MINUTE)).toBe('2d');
  });

  it('keeps the smaller unit when there is one', () => {
    expect(duration(45 * MINUTE)).toBe('45m');
    expect(duration(HOUR + 20 * MINUTE)).toBe('1h 20m');
    expect(duration(17 * DAY + 5 * HOUR)).toBe('17d 5h');
  });
});
