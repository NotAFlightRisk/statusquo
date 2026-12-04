import { afterEach, describe, expect, it, vi } from 'vitest';
import { cachet } from '../src/lib/server/adapters/cachet';

// Trimmed from demo.cachethq.io (Cachet 2.4), 4 Dec 2026
const MONKEYS = {
  id: 1,
  name: "Our monkeys aren't performing",
  status: 1,
  is_resolved: true,
  message: "We're investigating an issue with our monkeys not performing as they should be.",
  occurred_at: '2026-12-04 13:30:03',
  created_at: '2026-12-04 13:30:04',
  updated_at: '2026-12-04 13:30:04',
  permalink: 'https://demo.cachethq.io/incidents/1'
};
const OPEN = { ...MONKEYS, id: 2, name: 'This is an unresolved incident', is_resolved: false };
const RESET = {
  id: 1,
  name: 'Demo resets every half hour!',
  status: 0,
  scheduled_at: '2026-12-04 15:30:05',
  completed_at: '2026-12-04 13:42:45'
};
const component = (id: number, status = 1) => ({ id, name: `Component ${id}`, status });

/** Pages like Cachet does: 20 a page, oldest first unless asked otherwise. */
const serve = (tables: Record<string, { id: number }[]>) =>
  vi.stubGlobal('fetch', async (href: string) => {
    const url = new URL(href);
    const rows = tables[url.pathname] ?? [];
    const ordered = url.searchParams.get('order') === 'desc' ? [...rows].reverse() : rows;
    const size = Number(url.searchParams.get('per_page') ?? 20);
    return Response.json({ data: ordered.slice(0, size) });
  });

afterEach(() => vi.unstubAllGlobals());

describe('cachet', () => {
  it('tells fixed incidents from open ones, and reads maintenance from schedules', async () => {
    serve({
      '/api/v1/components': [component(1)],
      '/api/v1/incidents': [MONKEYS, OPEN],
      '/api/v1/schedules': [RESET]
    });
    const data = await cachet.load('https://demo.cachethq.io');
    expect(data?.incidents.map((incident) => [incident.id, incident.resolved])).toEqual([
      ['2', false],
      ['1', true]
    ]);
    expect(data?.incidents[0]).toMatchObject({
      level: 'unknown',
      startedAt: '2026-12-04T13:30:03Z'
    });
    expect(data?.maintenances).toMatchObject([
      { title: 'Demo resets every half hour!', startsAt: '2026-12-04T15:30:05Z', endsAt: null }
    ]);
  });

  it('gets the newest incidents and every component past the first page', async () => {
    serve({
      '/api/v1/components': [
        ...Array.from({ length: 24 }, (_, index) => component(index + 1)),
        component(25, 4)
      ],
      '/api/v1/incidents': Array.from({ length: 30 }, (_, index) => ({ ...MONKEYS, id: index + 1 }))
    });
    const data = await cachet.load('https://demo.cachethq.io');
    expect(data?.level).toBe('major');
    expect(data?.incidents[0].id).toBe('30');
  });
});
