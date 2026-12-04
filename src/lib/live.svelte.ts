import type { Board } from './types';

export function livePoll(source: () => Board, seconds: () => number) {
  let fetched = $state<Board | null>(null);
  let stale = $state(false);

  // Navigating between boards reuses this component, so a read for the old token is dropped.
  let board = $derived(fetched?.token === source().token ? fetched : source());

  $effect(() => {
    const url = `/api/board/${source().token}`;
    const every = seconds() * 1000;
    let timer = setTimeout(poll, every);
    let paused = false;
    let stopped = false;

    async function poll() {
      if (document.hidden) {
        paused = true;
        return;
      }
      try {
        // 'no-cache' revalidates, so no cache along the way can freeze the board
        const res = await fetch(url, {
          cache: 'no-cache',
          headers: { accept: 'application/json' }
        });
        if (!res.ok) throw new Error(String(res.status));
        fetched = await res.json();
        stale = false;
      } catch {
        stale = true;
      }
      if (!stopped) timer = setTimeout(poll, every);
    }

    function wake() {
      if (document.hidden || !paused) return;
      paused = false;
      poll();
    }

    document.addEventListener('visibilitychange', wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
    };
  });

  return {
    get board() {
      return board;
    },
    get stale() {
      return stale;
    }
  };
}
