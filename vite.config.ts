import adapterCloudflare from '@sveltejs/adapter-cloudflare';
import adapterNode from '@sveltejs/adapter-node';
import adapterVercel from '@sveltejs/adapter-vercel';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { sentryVitePlugin } from '@sentry/vite-plugin';
import { sveltekit } from '@sveltejs/kit/vite';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const plausible = process.env.PUBLIC_PLAUSIBLE_SCRIPT ?? '';
const pulse = plausible ? [new URL(plausible).origin as `${string}.${string}`] : [];
const sentry = process.env.PUBLIC_SENTRY_DSN ?? '';
const oops = sentry ? [new URL(sentry).origin as `${string}.${string}`] : [];
// Svelte's SSR stand-in for an img onerror, so it can replay the event after hydrating
const SVELTE_ERROR_REPLAY = 'sha256-7dQwUgLau1NFCCGjfn9FsYptB6ZtWxJin6VohGIu20I=';
const uploadMaps = Boolean(process.env.SENTRY_AUTH_TOKEN && process.env.SENTRY_URL);

const adapters = {
  node: () => adapterNode(),
  vercel: () => adapterVercel({ runtime: 'nodejs22.x' }),
  cloudflare: () => adapterCloudflare()
};
const target = process.env.ADAPTER ?? (process.env.VERCEL ? 'vercel' : 'cloudflare');
const adapter = adapters[target as keyof typeof adapters] ?? adapters.cloudflare;
const workersStandIn = {
  'cloudflare:workers': fileURLToPath(new URL('src/lib/server/workers.ts', import.meta.url))
};

export default defineConfig({
  define: {
    'import.meta.env.PUBLIC_PLAUSIBLE_SCRIPT': JSON.stringify(plausible),
    'import.meta.env.PUBLIC_SENTRY_DSN': JSON.stringify(sentry),
    'import.meta.env.SENTRY_RELEASE': JSON.stringify(process.env.GITHUB_SHA ?? '')
  },
  resolve: { alias: adapter === adapters.cloudflare ? {} : workersStandIn },
  plugins: [
    sveltekit({
      preprocess: vitePreprocess(),
      adapter: adapter(),
      csp: {
        mode: 'auto',
        directives: {
          'default-src': ['self'],
          'script-src': ['self', 'unsafe-hashes', SVELTE_ERROR_REPLAY, ...pulse],
          'connect-src': ['self', ...pulse, ...oops],
          'img-src': ['self', 'data:', 'https:'],
          'style-src': ['self', 'unsafe-inline'],
          'font-src': ['self'],
          'base-uri': ['none'],
          'form-action': ['self'],
          'frame-ancestors': ['none']
        }
      }
    }),
    uploadMaps &&
      sentryVitePlugin({
        telemetry: false,
        release: { create: false, finalize: false, setCommits: false, deploy: false },
        bundleSizeOptimizations: { excludeDebugStatements: true, excludeTracing: true },
        sourcemaps: {
          assets: '.svelte-kit/output/client/**',
          filesToDeleteAfterUpload: '.svelte-kit/output/**/*.map'
        }
      })
  ],
  build: {
    // Fontsource subsets are small enough that Vite inlines them, which a strict CSP then blocks.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
    sourcemap: uploadMaps && 'hidden'
  },
  test: { include: ['tests/**/*.test.ts'], alias: workersStandIn }
});
