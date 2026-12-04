import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadFeedItems, splitFeedItems, strip } from '../src/lib/server/adapters/feed';

const FEED = `<?xml version="1.0"?><rss><channel>
  <item><title>Delayed builds</title><pubDate>Mon, 01 Dec 2026 10:00:00 GMT</pubDate></item>
</channel></rss>`;

const page = (...links: string[]) =>
  `<html><head>${links.map((href) => `<link rel="alternate" type="application/rss+xml" ${href}>`).join('')}</head></html>`;

const serve = (pages: Record<string, string>) => {
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url);
    return url in pages ? new Response(pages[url]) : new Response('', { status: 404 });
  });
  return asked;
};

afterEach(() => vi.unstubAllGlobals());

describe('strip', () => {
  it('turns entity-escaped markup into text', () => {
    expect(
      strip(
        '&lt;p&gt;&lt;strong&gt;SCHEDULED&lt;/strong&gt; Nov &lt;var data-var=&#39;date&#39;&gt;28&lt;/var&gt;&lt;/p&gt;'
      )
    ).toBe('SCHEDULED Nov 28');
  });

  it('strips real tags and keeps an escaped ampersand as text', () => {
    expect(strip('<a href="https://x.test">open</a> a ticket &amp;lt;here&amp;gt;')).toBe(
      'open a ticket &lt;here&gt;'
    );
  });

  it('leaves a less-than in plain text alone', () => {
    expect(strip('latency &lt; 5 ms &gt; expected')).toBe('latency < 5 ms > expected');
  });
});

describe('loadFeedItems', () => {
  it('reads a pasted feed address as the feed', async () => {
    const asked = serve({ 'https://status.example.com/rss/all.rss': FEED });
    const items = await loadFeedItems('https://status.example.com/rss/all.rss');
    expect(items.map((item) => item.title)).toEqual(['Delayed builds']);
    expect(asked).toHaveLength(1);
  });

  it('prefers the English feed when a page lists several', async () => {
    const asked = serve({
      'https://status.example.com': page(
        'title="German atom feed" href="./de.atom"',
        'title="English atom feed" href="./en.atom"'
      ),
      'https://status.example.com/en.atom': FEED
    });
    await loadFeedItems('https://status.example.com');
    expect(asked[1]).toBe('https://status.example.com/en.atom');
  });

  it('only tries the first two feeds a page lists, and skips a broken one', async () => {
    const asked = serve({
      'https://status.example.com': page(
        'href="http://["',
        ...Array.from({ length: 50 }, (_, index) => `href="/feed-${index}.rss"`)
      )
    });
    expect(await loadFeedItems('https://status.example.com')).toEqual([]);
    expect(asked.filter((url) => url.includes('/feed-'))).toEqual([
      'https://status.example.com/feed-0.rss',
      'https://status.example.com/feed-1.rss'
    ]);
  });
});

const item = (title: string, body: string) => ({
  id: title,
  title,
  body,
  at: '2026-11-01T10:00:00Z'
});

describe('splitFeedItems', () => {
  it('never grades an incident as operational', () => {
    const { incidents } = splitFeedItems([
      item('Server Not Available Error', '[Resolved] The connectivity issue is resolved'),
      item('Cloud API Fails', 'Status: Resolved. Everything is back to normal')
    ]);
    expect(incidents.map((incident) => incident.level)).toEqual(['unknown', 'unknown']);
  });

  it('still reads the severity when the feed gives one', () => {
    const { incidents } = splitFeedItems([
      item('API down', '[Resolved] We fixed it'),
      item('Resolved: Heroku Service Degradation', 'Incident resolved.')
    ]);
    expect(incidents.map((incident) => incident.level)).toEqual(['major', 'degraded']);
  });
});
