import { error } from '@sveltejs/kit';
import { decodeToken } from '#lib/token.js';
import type { Board } from '#lib/types.js';
import { loadBoard } from './board';
import { siteConfig } from './config';

const pagesOf = (token: string) =>
  JSON.stringify(
    decodeToken(token)
      .map((target) => target.url)
      .sort()
  );

/** Boards are read straight off the URL, so a bad token is a 404 with a reason. */
export async function boardOrFail(token: string): Promise<Board> {
  const { pinned, builder, title } = siteConfig();
  const own = pinned !== null && pagesOf(token) === pagesOf(pinned);
  if (!builder && !own) error(404, 'This instance only shows its own board.');
  const board = await loadBoard(token, own ? title : undefined);
  if (!board.services.length) {
    error(404, 'None of those look like status pages. Check the addresses and try again.');
  }
  return board;
}

export function cacheHeaders(setHeaders: (headers: Record<string, string>) => void): void {
  const { refreshSeconds } = siteConfig();
  setHeaders({ 'cache-control': `public, max-age=0, s-maxage=${refreshSeconds}` });
}
