<script lang="ts">
  import { page } from '$app/state';

  interface Props {
    title: string;
    description: string;
    feed?: string;
    noindex?: boolean;
  }

  let { title, description, feed, noindex = false }: Props = $props();

  let canonical = $derived(new URL(page.url.pathname, page.url.origin).href);
  let image = $derived(new URL('/og.png', page.url.origin).href);
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={description} />
  <link rel="canonical" href={canonical} />
  <meta property="og:title" content={title} />
  <meta property="og:description" content={description} />
  <meta property="og:url" content={canonical} />
  <meta property="og:type" content="website" />
  <meta property="og:image" content={image} />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta
    property="og:image:alt"
    content="A statusquo board, with each provider's status and its last 90 days of incidents"
  />
  <meta name="twitter:card" content="summary_large_image" />
  {#if feed}
    <link rel="alternate" type="application/rss+xml" title="{title} feed" href={feed} />
  {/if}
  {#if noindex}
    <meta name="robots" content="noindex, follow" />
  {/if}
</svelte:head>
