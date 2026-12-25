/*
 * The service worker. It keeps two kinds of things, both the same for everyone:
 * the app's files, whose names change with their content, and the page that is
 * shown without a connection. It never keeps a page of the site or an answer of
 * the server, so nothing of one account can be shown to another, and nobody is
 * left with old code: pages always come from the server.
 *
 * It is registered as `/sw.js?v=<build>&lang=<language>`, so a new version of
 * the site or another language makes a new one, with a new cache.
 */
const params = new URL(self.location.href).searchParams;
const CACHE = `app-${params.get('v')}-${params.get('lang')}`;
const OFFLINE = '/offline';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const response = await fetch(`${OFFLINE}?lang=${encodeURIComponent(params.get('lang') ?? '')}`, { cache: 'reload' });
      if (!response.ok) throw new Error('No offline page.');
      await (await caches.open(CACHE)).put(OFFLINE, response);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((name) => name !== CACHE);
      await Promise.all(old.map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.match(OFFLINE, { cacheName: CACHE })) ?? Response.error()));
  } else if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(staticFile(request));
  }
});

async function staticFile(request) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(request);
  if (kept) return kept;
  const response = await fetch(request);
  // A full disk must not lose the file that is already here.
  if (response.status === 200) await cache.put(request, response.clone()).catch(() => {});
  return response;
}
