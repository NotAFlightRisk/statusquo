import { waitUntil } from 'cloudflare:workers';
import type { Board, Service, Target } from '#lib/types.js';
import { worst } from '#lib/status.js';
import { decodeToken, encodeToken, slugFor } from '#lib/token.js';
import { ADAPTERS, BY_ID } from './adapters';
import { siteConfig } from './config';

const MEMO_MS = 30_000;
const MEMO_LIMIT = 300;
const DEADLINE_MS = 12_000;
const memo = new Map<string, { at: number; service: Promise<Service> }>();

const byNewest = (a: string, b: string) => new Date(b).valueOf() - new Date(a).valueOf();

function dedupe<T extends { id: string }>(items: T[]): T[] {
  const seen = new Map<string, T>();
  for (const item of items) if (!seen.has(item.id)) seen.set(item.id, item);
  return [...seen.values()];
}

function iconFor(template: string, target: Target): string {
  const domain = target.entry?.site ?? new URL(target.url).host;
  return template.replace('{domain}', domain);
}

function baseFor(target: Target, icons: string) {
  return {
    token: target.token,
    slug: slugFor(target),
    url: target.url,
    icon: iconFor(icons, target),
    name: target.entry?.name ?? new URL(target.url).host
  };
}

function unread(base: ReturnType<typeof baseFor>, error: string): Service {
  return {
    ...base,
    level: 'unknown',
    summary: '',
    provider: 'none',
    providerLabel: 'Unrecognised',
    components: [],
    incidents: [],
    maintenances: [],
    error
  };
}

async function load(target: Target, icons: string): Promise<Service> {
  const base = baseFor(target, icons);
  const hinted = target.entry?.provider ? BY_ID.get(target.entry.provider) : undefined;
  const order = hinted ? [hinted, ...ADAPTERS.filter((one) => one !== hinted)] : ADAPTERS;

  for (const adapter of order) {
    // A provider that answers with an unexpected shape is a miss, not a broken board
    const data = await adapter.load(target.url).catch(() => null);
    if (!data) continue;
    return {
      ...base,
      ...data,
      name: target.entry?.name || data.name || base.name,
      provider: adapter.id,
      providerLabel: adapter.label,
      incidents: dedupe(data.incidents).sort((a, b) => byNewest(a.startedAt, b.startedAt)),
      maintenances: dedupe(data.maintenances).sort(
        (a, b) => new Date(a.startsAt).valueOf() - new Date(b.startsAt).valueOf()
      )
    };
  }

  return unread(
    base,
    target.entry
      ? "Didn't answer just now."
      : 'No status API or feed found here. Check the URL points at the status page itself.'
  );
}

function cached(target: Target, icons: string, lifeMs: number): Promise<Service> {
  const key = `${target.url}|${icons}`;
  const now = Date.now();
  const hit = memo.get(key);
  if (hit && now - hit.at < lifeMs) return hit.service;

  // oldest first, so the first one still alive means the rest are too
  for (const [old, entry] of memo) {
    if (now - entry.at < lifeMs && memo.size < MEMO_LIMIT) break;
    memo.delete(old);
  }
  const service = load(target, icons);
  memo.delete(key);
  memo.set(key, { at: now, service });
  // a promise dies with the request that made it, so keep that one going for the rest
  waitUntil(service.catch(() => memo.delete(key)));
  return service;
}

function inTime(service: Promise<Service>, target: Target, icons: string): Promise<Service> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<Service>((resolve) => {
    timer = setTimeout(
      () => resolve(unread(baseFor(target, icons), "Didn't answer in time.")),
      DEADLINE_MS
    );
  });
  return Promise.race([service, late]).finally(() => clearTimeout(timer));
}

export async function loadBoard(token: string, title?: string): Promise<Board> {
  const targets = decodeToken(token);
  const { icons, refreshSeconds } = siteConfig();
  const lifeMs = Math.max(MEMO_MS, refreshSeconds * 1000);
  const services = await Promise.all(
    targets.map((target) => inTime(cached(target, icons, lifeMs), target, icons))
  );
  return {
    token: encodeToken(targets),
    title: title || defaultTitle(services),
    level: worst(services.map((service) => service.level)),
    services,
    fetchedAt: new Date().toISOString()
  };
}

function defaultTitle(services: Service[]): string {
  const names = services.map((service) => service.name);
  if (!names.length) return 'Empty status page';
  if (names.length <= 3) return names.join(', ');
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
}
