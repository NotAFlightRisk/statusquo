import { scrub } from './reporting';

type Payload = { u: string; r: string | null };

const clean = (url: string) => new URL(scrub(url)).href;

declare global {
  interface Window {
    plausible: {
      init(options: { endpoint: string; transformRequest(payload: Payload): Payload }): void;
    };
  }
}

export function loadPlausible(src: string = import.meta.env.PUBLIC_PLAUSIBLE_SCRIPT) {
  if (!src) return;
  const script = Object.assign(document.createElement('script'), { src, async: true });
  script.onload = () =>
    window.plausible.init({
      endpoint: new URL('/api/event', src).href,
      transformRequest: (payload) => ({
        ...payload,
        u: clean(payload.u),
        r: payload.r && clean(payload.r)
      })
    });
  document.head.append(script);
}
