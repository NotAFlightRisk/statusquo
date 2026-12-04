/// <reference types="@sveltejs/adapter-cloudflare" />

declare module 'cloudflare:workers' {
  export function waitUntil(work: Promise<unknown>): void;
}
