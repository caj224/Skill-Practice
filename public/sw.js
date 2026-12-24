const CACHE = "skill-practice-v1";

// Build filenames change on every release, so read them out of index.html.
// That way the app works offline after a single visit.
self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const res = await fetch("./", { cache: "reload" });
    const html = await res.clone().text();
    await cache.put("./", res);
    await cache.addAll([...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => m[1]));
  })());
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k.startsWith("skill-practice-") && k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

// Network first, cache when offline.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
    }
    return res;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true, ignoreVary: true })) ?? Response.error()));
});
