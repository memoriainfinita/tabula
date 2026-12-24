// Service worker: the whole app is cached on install, so it opens without a connection.
// A new version waits until the user accepts it.
export {};
declare const self: ServiceWorkerGlobalScope;
// Filled in at build time by build/sw-plugin.ts.
declare const __PRECACHE__: string[];
declare const __VERSION__: string;
declare const __CSP__: string;

// Other apps share this origin on GitHub Pages: only caches with this prefix are ours to delete.
const PREFIX = 'tabula-shell-';
const SHELL = PREFIX + __VERSION__;
const scopeUrl = (path: string) => new URL(path, self.registration.scope).href;
const files = new Set(__PRECACHE__.map(scopeUrl));

self.addEventListener('install', (event) => {
  event.waitUntil(
    // 'reload' skips the HTTP cache so index.html and its assets come from the same deploy.
    caches.open(SHELL).then((cache) => cache.addAll([...files].map((url) => new Request(url, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith(PREFIX) && n !== SHELL).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'skip-waiting') void self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  if (request.mode === 'navigate') return event.respondWith(page(request));
  const url = request.url.split(/[?#]/)[0];
  if (files.has(url)) {
    event.respondWith(caches.match(url, { cacheName: SHELL, ignoreVary: true }).then((r) => r ?? fetch(request)));
  }
});

/** The page gets its policy as a header too: only a header can forbid framing it. */
async function page(request: Request): Promise<Response> {
  const cached = (await caches.match(scopeUrl('index.html'), { cacheName: SHELL, ignoreVary: true })) ?? (await fetch(request));
  const headers = new Headers(cached.headers);
  headers.set('Content-Security-Policy', __CSP__);
  return new Response(cached.body, { status: cached.status, headers });
}
