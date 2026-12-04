import { describe, expect, it } from 'vitest';
import {
  byMonth,
  daysSinceIncident,
  heatmap,
  meanMinutes,
  running,
  upcoming
} from '../src/lib/stats';
import { coverageStart, tracePath } from '../src/lib/trace';
import type { Incident, Maintenance } from '../src/lib/types';

const NOW = Date.parse('2026-08-29T12:00:00Z');
const DAY = 86_400_000;

const incident = (daysAgo: number, extra: Partial<Incident> = {}): Incident => ({
  id: `i${daysAgo}${extra.level ?? ''}`,
  title: 'Something broke',
  level: 'major',
  status: 'resolved',
  resolved: true,
  startedAt: new Date(NOW - daysAgo * DAY).toISOString(),
  endedAt: new Date(NOW - daysAgo * DAY + 2 * 3600_000).toISOString(),
  updates: [],
  ...extra
});

describe('heatmap', () => {
  it('marks the days an incident actually spanned', () => {
    const cells = heatmap([incident(3)], 10, NOW);
    expect(cells).toHaveLength(10);
    expect(cells.filter((cell) => cell.level === 'major')).toHaveLength(1);
    expect(cells.at(-1)?.level).toBe('operational');
  });

  it('treats a short history as complete, so a quiet service reads as quiet', () => {
    const cells = heatmap([incident(3)], 90, NOW);
    expect(cells.every((cell) => cell.covered)).toBe(true);
  });

  it('runs an open incident through to today rather than stopping after a day', () => {
    const cells = heatmap([incident(5, { endedAt: null, resolved: false })], 10, NOW);
    expect(cells.filter((cell) => cell.level === 'major').length).toBeGreaterThanOrEqual(5);
  });

  it('keeps a resolved incident with no end time to the day it started', () => {
    const cells = heatmap([incident(5, { endedAt: null })], 10, NOW);
    expect(cells.filter((cell) => cell.level === 'major')).toHaveLength(1);
  });

  it('marks days before a paged-out history as unpublished, not as fine', () => {
    const capped = Array.from({ length: 30 }, (_, index) => incident(index + 1));
    const cells = heatmap(capped, 90, NOW);
    expect(cells[0].covered).toBe(false);
    expect(cells.at(-1)?.covered).toBe(true);
    expect(cells.filter((cell) => !cell.covered).length).toBeGreaterThan(50);
  });

  it("doesn't call days clean from before the feed starts", () => {
    const cells = heatmap([], 90, NOW, new Date(NOW - 3 * DAY).toISOString());
    expect(cells.filter((cell) => cell.covered)).toHaveLength(4);
  });

  it('still vouches for today when the feed only has maintenance ahead', () => {
    const cells = heatmap([], 90, NOW, new Date(NOW + 3 * DAY).toISOString());
    expect(cells.filter((cell) => cell.covered)).toHaveLength(1);
  });
});

describe('tracePath', () => {
  it('draws nothing over the window it has no history for', () => {
    const capped = Array.from({ length: 30 }, (_, index) => incident(index + 1));
    const cells = heatmap(capped, 90, NOW);
    expect(coverageStart(cells)).toBeGreaterThan(0);
    expect(tracePath(cells, 720, 40)).not.toBe('');
  });

  it('is deterministic, so the server and the client draw the same line', () => {
    const cells = heatmap([incident(2)], 30, NOW);
    expect(tracePath(cells, 720, 40)).toBe(tracePath(cells, 720, 40));
  });

  it('has no line at all when nothing is covered', () => {
    expect(tracePath([], 720, 40)).toBe('');
  });
});

describe('byMonth', () => {
  it('counts each incident into the month it started', () => {
    const buckets = byMonth([incident(1), incident(2), incident(200)], 12, NOW);
    expect(buckets).toHaveLength(12);
    expect(buckets.at(-1)?.total).toBe(2);
    expect(buckets.reduce((sum, bucket) => sum + bucket.total, 0)).toBe(3);
  });

  it('buckets by the UTC month, whatever offset the provider sent', () => {
    const late = incident(0, { startedAt: '2026-07-31T20:00:00-08:00' });
    expect(byMonth([late], 2, NOW).map((bucket) => bucket.total)).toEqual([0, 1]);
  });
});

describe('daysSinceIncident', () => {
  it('stays at zero while an incident is still open', () => {
    const open = incident(5, { endedAt: null, resolved: false });
    expect(daysSinceIncident([open], NOW)).toBe(0);
  });

  it('counts from when the last incident ended, not when it started', () => {
    const long = incident(10, { endedAt: new Date(NOW - 2 * DAY).toISOString() });
    expect(daysSinceIncident([incident(4), long], NOW)).toBe(2);
  });
});

describe('meanMinutes', () => {
  it('averages only the incidents that were actually closed', () => {
    expect(meanMinutes([incident(1), incident(2, { endedAt: null })])).toBe(120);
  });

  it('says nothing rather than zero when no incident has a resolved time', () => {
    expect(meanMinutes([incident(1, { endedAt: null })])).toBeNull();
  });
});

const hours = (count: number) => new Date(NOW + count * 3600_000).toISOString();

const window = (from: number, to: number | null, status = 'scheduled'): Maintenance => ({
  id: `m${from}`,
  title: 'Planned work',
  status,
  startsAt: hours(from),
  endsAt: to === null ? null : hours(to),
  updates: []
});

describe('upcoming', () => {
  it('drops a window that finished this morning', () => {
    expect(upcoming([window(-6, -2), window(-6, 2, 'completed')], NOW)).toEqual([]);
  });

  it('keeps a long window that started weeks ago but is still going', () => {
    const long = window(-24 * 20, 24 * 7, 'in_progress');
    expect(upcoming([long], NOW)).toEqual([long]);
  });

  it('gives a window with no end a day from its start', () => {
    const fresh = window(-2, null);
    expect(upcoming([fresh, window(-30, null)], NOW)).toEqual([fresh]);
  });

  it('never lists a feed window that came without a date', () => {
    expect(upcoming([{ ...window(0, null), startsAt: '' }], NOW)).toEqual([]);
  });
});

describe('running', () => {
  it('only runs a window between its start and its end', () => {
    expect(running(window(-1, 1), NOW)).toBe(true);
    expect(running(window(1, 3), NOW)).toBe(false);
    expect(running(window(-6, 2, 'completed'), NOW)).toBe(false);
  });

  it('never runs a window with no end time', () => {
    expect(running(window(-2, null), NOW)).toBe(false);
  });
});
