import { beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({
  STATUSQUO_PAGES: undefined as string | undefined,
  STATUSQUO_TITLE: undefined as string | undefined,
  STATUSQUO_TAGLINE: undefined as string | undefined,
  STATUSQUO_PUBLIC: undefined as string | undefined,
  STATUSQUO_REFRESH_SECONDS: undefined as string | undefined,
  STATUSQUO_ICONS: undefined as string | undefined
}));

vi.mock('$app/env/private', () => env);
vi.mock('../src/lib/server/board', () => ({
  loadBoard: async (token: string, title?: string) => ({ token, title, services: [{}] })
}));

const { siteConfig } = await import('../src/lib/server/config');
const { boardOrFail } = await import('../src/lib/server/load');

beforeEach(() => {
  for (const key of Object.keys(env)) env[key as keyof typeof env] = undefined;
});

describe('STATUSQUO_PAGES', () => {
  it('keeps slugs and tokens as they are, and turns addresses into tokens', () => {
    env.STATUSQUO_PAGES = 'github, u.status.example.org https://status.example.net';
    expect(siteConfig().pinned).toBe('github,u.status.example.org,u.status.example.net');
  });

  it('pins the same ten a board would show', () => {
    env.STATUSQUO_PAGES =
      'github,github,npm,stripe,cohere,groq,modal,openai,cursor,deepgram,baseten,anthropic';
    expect(siteConfig().pinned).toBe(
      'github,npm,stripe,cohere,groq,modal,openai,cursor,deepgram,baseten'
    );
  });

  it('pins nothing when none of it reads', () => {
    env.STATUSQUO_PAGES = 'nope, http://localhost';
    expect(siteConfig().pinned).toBeNull();
  });
});

describe('STATUSQUO_PUBLIC', () => {
  it('only locks an instance that has a board to lock to', () => {
    env.STATUSQUO_PUBLIC = 'false';
    expect(siteConfig().builder).toBe(true);
    env.STATUSQUO_PAGES = 'github';
    expect(siteConfig().builder).toBe(false);
  });

  it('refuses every board but the pinned one once locked', async () => {
    env.STATUSQUO_PAGES = 'github,npm';
    env.STATUSQUO_PUBLIC = 'false';
    await expect(boardOrFail('stripe')).rejects.toMatchObject({ status: 404 });
    await expect(boardOrFail('github')).rejects.toMatchObject({ status: 404 });
    await expect(boardOrFail('npm,github')).resolves.toMatchObject({ token: 'npm,github' });
  });

  it('still shows any board when left on', async () => {
    env.STATUSQUO_PAGES = 'github';
    await expect(boardOrFail('stripe')).resolves.toMatchObject({ token: 'stripe' });
  });
});

describe('STATUSQUO_TITLE', () => {
  it('names the pinned board wherever it shows, and only that one', async () => {
    env.STATUSQUO_PAGES = 'github';
    env.STATUSQUO_TITLE = 'Acme dependencies';
    await expect(boardOrFail('github')).resolves.toMatchObject({ title: 'Acme dependencies' });
    await expect(boardOrFail('stripe')).resolves.toMatchObject({ title: undefined });
  });
});
