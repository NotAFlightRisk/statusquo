import * as env from '$app/env/private';
import { BY_SLUG } from '#lib/catalogue.js';
import { decodeToken, encodeToken, tokenFor } from '#lib/token.js';

export interface SiteConfig {
  /** Set STATUSQUO_PAGES to pin one board as the homepage, which is how self-hosters run it. */
  pinned: string | null;
  title: string;
  tagline: string;
  builder: boolean;
  refreshSeconds: number;
  icons: string;
}

const tokenOf = (part: string) =>
  BY_SLUG.has(part) || /^[ub]\./.test(part) ? part : (tokenFor(part) ?? part);

const list = (raw: string) =>
  raw
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(tokenOf)
    .join(',');

export function siteConfig(): SiteConfig {
  const pages = decodeToken(list(env.STATUSQUO_PAGES ?? ''));
  const pinned = pages.length ? encodeToken(pages) : null;
  return {
    pinned,
    title: env.STATUSQUO_TITLE?.trim() || 'statusquo',
    tagline: env.STATUSQUO_TAGLINE?.trim() || 'Every status page you depend on, on one page',
    // With nothing pinned there's nothing to lock to, so the builder stays
    builder: !pinned || env.STATUSQUO_PUBLIC?.trim().toLowerCase() !== 'false',
    refreshSeconds: Math.max(15, Number(env.STATUSQUO_REFRESH_SECONDS) || 60),
    icons: env.STATUSQUO_ICONS?.trim() || 'https://icons.duckduckgo.com/ip3/{domain}.ico'
  };
}
