import type { RequestHandler } from './$types';
import { boardOrFail, cacheHeaders } from '#lib/server/load.js';
import { slimBoard } from '#lib/slim.js';

/** What the page polls. The client asks with cache 'no-cache' so the edge still answers. */
export const GET: RequestHandler = async ({ params, setHeaders }) => {
  const board = await boardOrFail(params.token);
  cacheHeaders(setHeaders);
  return Response.json(slimBoard(board), {
    headers: { 'last-modified': new Date(board.fetchedAt).toUTCString() }
  });
};
