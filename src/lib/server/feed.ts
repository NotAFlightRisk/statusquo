import type { Board, Maintenance } from '#lib/types.js';
import { LEVELS } from '#lib/status.js';
import { allIncidents, allMaintenances } from '#lib/aggregate.js';
import { boardDescription } from '#lib/describe.js';
import { upcoming } from '#lib/stats.js';

const MAINTENANCE_CAP = 10;

const escape = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Provider-controlled, so anything that is not a plain web link points back at us instead
const safeLink = (link: string | undefined, fallback: string) =>
  link && /^https?:\/\//i.test(link) ? link : fallback;

const rfc822 = (iso: string) => {
  const at = new Date(iso);
  return Number.isNaN(at.valueOf()) ? new Date().toUTCString() : at.toUTCString();
};

// Windows get booked weeks out, so they're news when first posted, not when they start
const announced = (entry: Maintenance) =>
  entry.updates
    .map((update) => update.at)
    .sort((a, b) => new Date(a).valueOf() - new Date(b).valueOf())[0] ?? entry.startsAt;

interface Entry {
  title: string;
  link: string;
  guid: string;
  at: string;
  body: string;
}

/** One combined feed per board, incidents and the next few maintenance windows, newest first. */
export function boardFeed(board: Board, origin: string): string {
  const base = `${origin}/s/${board.token}`;

  const entries: Entry[] = [
    ...allIncidents(board).map((incident) => ({
      title: `${incident.service.name}: ${incident.title}`,
      link: safeLink(incident.url, `${base}/${incident.service.slug}`),
      guid: `${incident.service.slug}-${incident.id}`,
      at: incident.startedAt,
      body: [
        `${LEVELS[incident.level].label}${incident.resolved ? ', resolved' : ', still open'}.`,
        incident.updates[0]?.body ?? ''
      ]
        .join(' ')
        .trim()
    })),
    ...upcoming(allMaintenances(board))
      .slice(0, MAINTENANCE_CAP)
      .map((entry) => ({
        title: `${entry.service.name}: scheduled maintenance, ${entry.title}`,
        link: safeLink(entry.url, `${base}/${entry.service.slug}`),
        guid: `${entry.service.slug}-maint-${entry.id}`,
        at: announced(entry),
        body: entry.updates[0]?.body ?? 'Scheduled maintenance window.'
      }))
  ]
    .sort((a, b) => new Date(b.at).valueOf() - new Date(a.at).valueOf())
    .slice(0, 100);

  const items = entries
    .map(
      (entry) => `    <item>
      <title>${escape(entry.title)}</title>
      <link>${escape(entry.link)}</link>
      <guid isPermaLink="false">${escape(entry.guid)}</guid>
      <pubDate>${rfc822(entry.at)}</pubDate>
      <description>${escape(entry.body)}</description>
    </item>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escape(board.title)} status</title>
    <link>${escape(base)}</link>
    <atom:link href="${escape(base)}/feed.xml" rel="self" type="application/rss+xml" />
    <description>${escape(boardDescription(board))}</description>
    <language>en</language>
    <lastBuildDate>${rfc822(board.fetchedAt)}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}
