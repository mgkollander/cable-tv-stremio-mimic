// Lets the app open like a regular app and remembers movie/show info so it loads fast.
const APP = 'cabletv-app-v2', DATA = 'cabletv-data-v1';
const FILES = ['./', 'index.html', 'cable.js', 'data.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(APP).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => ![APP, DATA].includes(k)).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.hostname.endsWith('strem.io')) { // movie & show info: use saved copy, refresh it in the background (max 1 day old)
    e.respondWith(caches.open(DATA).then(async c => {
      const hit = await c.match(e.request);
      const fresh = fetch(e.request).then(r => { if (r.ok) { const h = new Headers(r.headers); h.set('x-saved', Date.now());
        r.clone().blob().then(b => c.put(e.request, new Response(b, { headers: h }))); } return r; });
      if (hit && Date.now() - +hit.headers.get('x-saved') < 86400e3) return hit;
      return fresh.catch(() => hit || Response.error());
    }));
  } else if (url.origin === location.origin) { // the app itself: newest version when online, saved copy when offline
    e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(APP).then(c => c.put(e.request, cp)); return r; })
      .catch(() => caches.match(e.request)));
  }
});
