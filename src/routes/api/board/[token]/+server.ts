import type { RequestHandler } from './$types';
import { boardOrFail } from '#lib/server/load.js';
import { siteConfig } from '#lib/server/config.js';
import { slimBoard } from '#lib/slim.js';

/** What the page polls. The client asks with cache 'no-cache' so the edge still answers. */
export const GET: RequestHandler = async ({ params }) => {
  const board = await boardOrFail(params.token);
  return Response.json(slimBoard(board), {
    headers: {
      'cache-control': `public, max-age=0, s-maxage=${siteConfig().refreshSeconds}`,
      'last-modified': new Date(board.fetchedAt).toUTCString()
    }
  });
};
