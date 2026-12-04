import { afterEach, describe, expect, it, vi } from 'vitest';
import { instatus } from '../src/lib/server/adapters/instatus';

afterEach(() => vi.unstubAllGlobals());

const page = (status: string, components: string[]) =>
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.endsWith('/summary.json')) return Response.json({ page: { name: 'Acme', status } });
    if (url.endsWith('/v2/components.json')) {
      return Response.json({
        components: components.map((one, index) => ({ id: `c${index}`, name: 'API', status: one }))
      });
    }
    return new Response('nope', { status: 404 });
  });

describe('instatus', () => {
  it('reads one degraded component as degraded, not a partial outage', async () => {
    page('HASISSUES', ['OPERATIONAL', 'DEGRADEDPERFORMANCE']);
    expect((await instatus.load('https://status.acme.dev'))?.level).toBe('degraded');
  });

  it('takes the worst component when there is one', async () => {
    page('HASISSUES', ['MAJOROUTAGE']);
    expect((await instatus.load('https://status.acme.dev'))?.level).toBe('major');
  });

  it('falls back to the page when every component is fine', async () => {
    page('UNDERMAINTENANCE', ['OPERATIONAL']);
    expect((await instatus.load('https://status.acme.dev'))?.level).toBe('maintenance');
  });
});
