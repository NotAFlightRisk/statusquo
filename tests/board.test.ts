import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBoard } from '../src/lib/server/board';

vi.mock('../src/lib/server/config', () => ({
  siteConfig: () => ({ icons: 'https://icons.nowhere.dev/{domain}', refreshSeconds: 60 })
}));

const hits = new Map<string, number>();
const asked = (host: string) => hits.get(host) ?? 0;

function nothingThere(url: string) {
  const host = new URL(url).host;
  hits.set(host, asked(host) + 1);
  return Promise.resolve(new Response('', { status: 404 }));
}

beforeEach(() => {
  hits.clear();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('loadBoard', () => {
  it('shares one read between two loads that land together', async () => {
    vi.stubGlobal('fetch', nothingThere);
    await loadBoard('u.alone.nowhere.dev');
    const once = asked('alone.nowhere.dev');

    await Promise.all([loadBoard('u.pair.nowhere.dev'), loadBoard('u.pair.nowhere.dev')]);
    expect(once).toBeGreaterThan(0);
    expect(asked('pair.nowhere.dev')).toBe(once);
  });

  it('keeps a read for the refresh interval, then asks again', async () => {
    vi.stubGlobal('fetch', nothingThere);
    await loadBoard('u.held.nowhere.dev');
    const once = asked('held.nowhere.dev');

    vi.advanceTimersByTime(59_000);
    await loadBoard('u.held.nowhere.dev');
    expect(asked('held.nowhere.dev')).toBe(once);

    vi.advanceTimersByTime(2_000);
    await loadBoard('u.held.nowhere.dev');
    expect(asked('held.nowhere.dev')).toBe(once * 2);
  });

  it("answers without a provider that won't reply", async () => {
    vi.stubGlobal('fetch', (url: string) =>
      new URL(url).host === 'stuck.nowhere.dev' ? new Promise(() => {}) : nothingThere(url)
    );
    const pending = loadBoard('u.stuck.nowhere.dev,u.quick.nowhere.dev');
    await vi.advanceTimersByTimeAsync(12_000);
    const board = await pending;

    expect(board.services.map((service) => service.error)).toEqual([
      "Didn't answer in time.",
      'No status API or feed found here. Check the URL points at the status page itself.'
    ]);
  });
});
