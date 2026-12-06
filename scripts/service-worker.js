/* These placeholders are replaced by the offline-bundle build plugin. */
const VERSION = '__APP_VERSION__';
const BASE = '__APP_BASE__';
const PREFIX = `pdf-workbench-${encodeURIComponent(BASE)}-`;
const CACHE = '__CACHE_NAME__';
const FILES = __PRECACHE_FILES__;
const CLIENTS = `${PREFIX}client-versions`;
const ownCache = name => name.startsWith(PREFIX) && name !== CLIENTS;
const clientKey = id => new URL(`${BASE}__pwa_clients__/${encodeURIComponent(id)}`, self.location.origin).href;

async function clientVersion(id) {
  if (!id) return null;
  return (await (await caches.open(CLIENTS)).match(clientKey(id)))?.text() || null;
}
async function cleanCaches() {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const metadata = await caches.open(CLIENTS), live = new Set(windows.map(client => client.id));
  const versions = await Promise.all(windows.map(client => clientVersion(client.id)));
  for (const request of await metadata.keys()) {
    const id = decodeURIComponent(new URL(request.url).pathname.split('/').pop());
    if (!live.has(id)) await metadata.delete(request);
  }
  // Unknown clients may still run the older app that predates version messages.
  if (versions.some(version => !version)) return;
  const retained = new Set([CACHE, ...versions.map(version => `${PREFIX}${version}`)]);
  await Promise.all((await caches.keys()).filter(name => ownCache(name) && !retained.has(name)).map(name => caches.delete(name)));
}
const status = () => ({ type: 'PWA_STATUS', version: VERSION, offlineReady: true });
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE);
      await cache.addAll(FILES.map(url => new Request(url, { cache: 'reload' })));
      await self.skipWaiting();
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.clients.claim();
    for (const client of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) client.postMessage(status());
    await cleanCaches();
  })());
});
self.addEventListener('message', event => {
  if (event.data?.type !== 'CLIENT_VERSION' && event.data?.type !== 'GET_VERSION') return;
  event.waitUntil((async () => {
    if (event.data.type === 'CLIENT_VERSION' && event.source?.id && typeof event.data.version === 'string') {
      await (await caches.open(CLIENTS)).put(clientKey(event.source.id), new Response(event.data.version));
    }
    event.source?.postMessage(status());
    await cleanCaches();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(BASE) || url.pathname === `${BASE}sw.js`) return;
  event.respondWith((async () => {
    const current = await caches.open(CACHE);
    if (request.mode === 'navigate') {
      // The shell and all of its resources are installed as one complete version.
      // Never mix a newer network HTML document with an older offline installation.
      return (await current.match(`${BASE}index.html`)) || fetch(request);
    }
    const version = await clientVersion(event.clientId);
    if (version && `${PREFIX}${version}` !== CACHE) {
      const pinned = await (await caches.open(`${PREFIX}${version}`)).match(request);
      if (pinned) return pinned;
    }
    const cached = await current.match(request);
    if (cached) return cached;
    // Dedicated workers and old lazy chunks can outlive a controller change.
    for (const name of (await caches.keys()).filter(name => ownCache(name) && name !== CACHE)) {
      const previous = await (await caches.open(name)).match(request);
      if (previous) return previous;
    }
    // User documents and arbitrary network responses are never added to the cache.
    return fetch(request);
  })());
});
