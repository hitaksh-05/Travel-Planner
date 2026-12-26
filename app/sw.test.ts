import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const SITE = 'https://site.example';
const CODE = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');

/** Runs the worker with a pretend browser. `online` can be switched off. */
function worker(query = 'v=1') {
  const listeners: Record<string, (event: object) => void> = {};
  const stores = new Map<string, Map<string, Response>>();
  const state = { online: true, full: false, asked: [] as string[], skipped: false };
  const nameOf = (request: string | { url: string }) => (typeof request === 'string' ? request : request.url);
  const open = async (name: string) => {
    const store = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, store);
    return {
      match: async (request: string | { url: string }) => store.get(nameOf(request))?.clone(),
      put: async (request: string | { url: string }, response: Response) => {
        if (state.full) throw new DOMException('Quota', 'QuotaExceededError');
        store.set(nameOf(request), response);
      },
    };
  };
  runInNewContext(CODE, {
    URL,
    Response,
    self: {
      location: { href: `${SITE}/sw.js?${query}`, origin: SITE },
      addEventListener: (type: string, listener: (event: object) => void) => void (listeners[type] = listener),
      skipWaiting: async () => void (state.skipped = true),
      clients: { claim: async () => {} },
    },
    caches: {
      open,
      keys: async () => [...stores.keys()],
      delete: async (name: string) => stores.delete(name),
      match: async (request: string, { cacheName }: { cacheName: string }) => (await open(cacheName)).match(request),
    },
    fetch: async (request: string | { url: string }) => {
      if (!state.online) throw new TypeError('offline');
      state.asked.push(nameOf(request));
      return new Response(`from server: ${nameOf(request)}`);
    },
  });
  const run = async (type: 'install' | 'activate') => {
    let done: Promise<unknown> | undefined;
    listeners[type]({ waitUntil: (work: Promise<unknown>) => (done = work) });
    await done;
  };
  /** The worker's answer, or undefined if it leaves the request to the browser. */
  const get = (path: string, { mode = 'cors', method = 'GET' } = {}) => {
    let answer: Promise<Response> | undefined;
    listeners.fetch({
      request: { url: new URL(path, SITE).href, method, mode },
      respondWith: (response: Promise<Response>) => (answer = response),
    });
    return answer;
  };
  /** What a page of the site tells the worker. */
  const tell = async (data: unknown) => {
    let done: Promise<unknown> | undefined;
    listeners.message({ data, waitUntil: (work: Promise<unknown>) => (done = work) });
    await done;
  };
  const kept = () => [...stores.values()].flatMap((store) => [...store.keys()]).sort();
  return { state, stores, run, get, kept, tell };
}

describe('the service worker', () => {
  it('leaves requests with anything personal to the browser', async () => {
    const { run, get } = worker();
    await run('install');
    for (const path of ['/api/v1/trips/t1', '/api/v1/me', '/api/auth/get-session', '/trips/t1?_rsc=1', '/shared/abc', '/join', '/friend']) {
      expect(get(path), path).toBeUndefined();
    }
    expect(get('/trips', { method: 'POST', mode: 'navigate' })).toBeUndefined();
    expect(get('https://other.example/_next/static/a.js')).toBeUndefined();
  });

  it('keeps no page: without a connection every one is the offline page', async () => {
    const { run, get, kept, state } = worker();
    await run('install');
    expect(state.asked).toEqual(['/offline']);
    for (const path of ['/trips/t1', '/shared/abc', '/admin']) await get(path, { mode: 'navigate' });
    expect(kept()).toEqual(['/offline']);
    state.online = false;
    const page = await get('/trips/t1', { mode: 'navigate' });
    expect(await page!.text()).toBe('from server: /offline');
  });

  it('keeps the app’s files', async () => {
    const { get, state } = worker();
    await get('/_next/static/chunks/a.js');
    state.online = false;
    expect(await (await get('/_next/static/chunks/a.js'))!.text()).toContain('a.js');
  });

  it('gives a file even when it cannot be kept', async () => {
    const { get, state } = worker();
    state.full = true;
    expect(await (await get('/_next/static/chunks/a.js'))!.text()).toContain('a.js');
  });

  it('removes what a former version kept', async () => {
    const { run, stores } = worker('v=2');
    stores.set('app-1', new Map());
    await run('install');
    await run('activate');
    expect([...stores.keys()]).toEqual(['app-2']);
  });

  // Taking over from a worker that open pages use loses some of their requests in Chromium.
  it('waits for the pages of a former version to be closed', async () => {
    const { run, state } = worker();
    await run('install');
    expect(state.skipped).toBe(false);
  });

  it('keeps the offline page in the language of the last page', async () => {
    const { run, get, tell, state } = worker();
    await run('install');
    await tell({ lang: 'es' });
    state.online = false;
    // Without a connection the page that is there stays.
    await tell({ lang: 'hi' });
    expect(await (await get('/trips', { mode: 'navigate' }))!.text()).toBe('from server: /offline?lang=es');
  });
});
