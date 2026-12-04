import { describe, expect, it } from 'vitest';
import { boardFeed } from '../src/lib/server/feed';
import type { Board, Incident, Maintenance, Service } from '../src/lib/types';

const DAY = 86_400_000;
const NOW = Date.now();
const days = (count: number) => new Date(NOW + count * DAY).toISOString();

const incident = (index: number): Incident => ({
  id: `i${index}`,
  title: `Incident ${index}`,
  level: 'major',
  status: 'resolved',
  resolved: true,
  startedAt: days(-index - 1),
  endedAt: days(-index - 1 + 0.1),
  updates: []
});

const window = (index: number, posted = days(-5)): Maintenance => ({
  id: `m${index}`,
  title: `Window ${index}`,
  status: 'scheduled',
  startsAt: days(index + 1),
  endsAt: days(index + 1.2),
  updates: [{ at: posted, status: 'scheduled', body: 'Heads up' }]
});

const board = (incidents: Incident[], maintenances: Maintenance[]) =>
  ({
    token: 'demo',
    title: 'Demo',
    level: 'operational',
    fetchedAt: days(0),
    services: [
      {
        token: 'demo',
        slug: 'demo',
        name: 'Demo',
        level: 'operational',
        incidents,
        maintenances
      } as Service
    ]
  }) as Board;

const guids = (xml: string) => [...xml.matchAll(/<guid[^>]*>([^<]+)</g)].map((match) => match[1]);

describe('boardFeed', () => {
  it('keeps only the next ten windows, so incidents fill the rest', () => {
    const xml = boardFeed(
      board(
        Array.from({ length: 120 }, (_, index) => incident(index)),
        Array.from({ length: 40 }, (_, index) => window(index)).reverse()
      ),
      'https://example.com'
    );
    const all = guids(xml);
    expect(all).toHaveLength(100);
    expect(all.filter((guid) => guid.includes('-maint-')).sort()).toEqual(
      Array.from({ length: 10 }, (_, index) => `demo-maint-m${index}`)
    );
  });

  it('dates a window by when it was first posted, not by when it starts', () => {
    const posted = days(-3);
    const entry = window(20, posted);
    entry.updates.unshift({ at: days(-1), status: 'scheduled', body: 'Still on' });
    const xml = boardFeed(board([], [entry]), 'https://example.com');
    expect(xml).toContain(`<pubDate>${new Date(posted).toUTCString()}</pubDate>`);
  });

  it('leaves out windows that have finished', () => {
    const done = { ...window(0), status: 'completed', startsAt: days(-2), endsAt: days(-1.9) };
    expect(guids(boardFeed(board([incident(0)], [done]), 'https://example.com'))).toEqual([
      'demo-i0'
    ]);
  });
});
