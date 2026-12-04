import type { PageServerLoad } from './$types';
import { boardOrFail, cacheHeaders } from '#lib/server/load.js';
import { siteConfig } from '#lib/server/config.js';
import { slimBoard } from '#lib/slim.js';

const PROBLEMS: Record<string, string> = {
  empty: 'Pick at least one service, or paste a status page address.'
};

export const load: PageServerLoad = async ({ url, setHeaders }) => {
  const config = siteConfig();
  if (!config.pinned) {
    return {
      board: null,
      icons: config.icons,
      problem: PROBLEMS[url.searchParams.get('problem') ?? ''] ?? null
    };
  }

  cacheHeaders(setHeaders);
  return {
    board: slimBoard(await boardOrFail(config.pinned)),
    icons: config.icons,
    problem: null
  };
};
