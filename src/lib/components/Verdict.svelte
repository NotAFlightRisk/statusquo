<script lang="ts">
  import StatusMark from './StatusMark.svelte';
  import { verdict } from '#lib/describe.js';
  import { LEVELS } from '#lib/status.js';
  import { relative } from '#lib/format.js';
  import type { Board } from '#lib/types.js';

  interface Props {
    board: Board;
  }

  let { board }: Props = $props();

  let unreadable = $derived(board.services.filter((service) => service.error));

  function listed(names: string[]): string {
    return names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  }

  let headline = $derived.by(() => {
    const { group, names } = verdict(board.services);
    const total = board.services.length;
    const noun = total === 1 ? 'station' : 'stations';
    const verb = names.length === 1 ? 'is' : 'are';
    if (group === 'trouble') return `${listed(names)} ${verb} having trouble`;
    if (group === 'unreadable') return `Nothing readable across ${total} ${noun}`;
    if (group === 'maintenance') return `${listed(names)} ${verb} under maintenance`;
    if (group === 'unclear') return `No clear status from ${listed(names)}`;
    return `All ${total} ${noun} running clean`;
  });
</script>

<div class="verdict">
  <StatusMark level={board.level} size={44} />
  <div>
    <h1>{headline}</h1>
    <p class="stamp">
      {LEVELS[board.level].label} · read {relative(board.fetchedAt)}
      {#if unreadable.length && unreadable.length < board.services.length}
        · {unreadable.length} unreadable
      {/if}
    </p>
  </div>
</div>

<style>
  .verdict {
    display: flex;
    align-items: center;
    gap: var(--space-4);
  }

  h1 {
    margin-block-end: var(--space-2);
  }
</style>
