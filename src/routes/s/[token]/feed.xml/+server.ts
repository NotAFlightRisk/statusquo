import type { RequestHandler } from './$types';
import { boardOrFail, cacheHeaders } from '#lib/server/load.js';
import { boardFeed } from '#lib/server/feed.js';

export const GET: RequestHandler = async ({ params, url, setHeaders }) => {
  const board = await boardOrFail(params.token);
  cacheHeaders(setHeaders);
  return new Response(boardFeed(board, url.origin), {
    headers: { 'content-type': 'application/rss+xml; charset=utf-8' }
  });
};
