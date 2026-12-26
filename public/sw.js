/*
 * The service worker. It keeps two kinds of things, both the same for everyone:
 * the app's files, whose names change with their content, and the page that is
 * shown without a connection. It never keeps a page of the site or an answer of
 * the server, so nothing of one account can be shown to another, and nobody is
 * left with old code: pages always come from the server.
 *
 * It is registered as `/sw.js?v=<build>`, so a new version of the site makes a
 * new one, with a new cache. The new one waits until the site's pages are closed:
 * taking over from a worker in use (skipWaiting) makes Chromium now and then
 * lose a page's files or never load the next page. For the same reason the
 * language is not in the address: pages say it in a message.
 */
const params = new URL(self.location.href).searchParams;
const CACHE = `app-${params.get('v')}`;
const OFFLINE = '/offline';

/** Keeps the offline page, in the named language or else the visitor's. */
async function keepOffline(lang) {
  const response = await fetch(lang ? `${OFFLINE}?lang=${encodeURIComponent(lang)}` : OFFLINE, { cache: 'reload' });
  if (!response.ok) throw new Error('No offline page.');
  await (await caches.open(CACHE)).put(OFFLINE, response);
}

self.addEventListener('install', (event) => {
  event.waitUntil(keepOffline());
});

self.addEventListener('message', (event) => {
  // Without a connection, the page that is there stays.
  if (event.data?.lang) event.waitUntil(keepOffline(event.data.lang).catch(() => {}));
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
