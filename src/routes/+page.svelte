<script lang="ts">
  import BoardView from '#lib/components/BoardView.svelte';
  import Builder from '#lib/components/Builder.svelte';
  import Meta from '#lib/components/Meta.svelte';
  import { CATALOGUE } from '#lib/catalogue.js';
  import { boardDescription } from '#lib/describe.js';

  let { data } = $props();

  const pitch =
    `Combine GitHub, Cloudflare, npm and ${CATALOGUE.length - 3} other status pages into one ` +
    'dashboard and one RSS feed. No account, no database, the board lives in its own URL.';
</script>

{#if data.board}
  <Meta
    title="{data.site.title} · status"
    description={boardDescription(data.board)}
    feed="/s/{data.board.token}/feed.xml"
  />
  <p class="tagline">{data.site.tagline}</p>
  <BoardView
    board={data.board}
    base="/s/{data.board.token}"
    refreshSeconds={data.site.refreshSeconds}
  />
{:else}
  <Meta title="statusquo · every status page you depend on, on one page" description={pitch} />
  <Builder tagline={data.site.tagline} icons={data.icons} problem={data.problem ?? undefined} />
{/if}

<style>
  .tagline {
    max-width: var(--measure);
    color: var(--text-muted);
  }
</style>
