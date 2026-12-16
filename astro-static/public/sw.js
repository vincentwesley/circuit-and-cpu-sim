// Offline fallback. Network-first for every same-origin GET (unhashed files never go stale); cache only answers when offline.
// Register from an external script (CSP script-src 'self'), never inline. Bump the version to drop old caches.
const C = "{{CACHE_NAME}}-v1";
const PRE = ["/"]; // {{PRECACHED_PATHS}}
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(C).then((c) => c.addAll(PRE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/")) return; // live data is never cached
  const put = (res) => { if (res.ok) { const k = res.clone(); caches.open(C).then((c) => c.put(r, k)); } return res; };
  e.respondWith(fetch(r).then(put).catch(() => caches.match(r).then((m) => m || (r.mode === "navigate" ? caches.match("/") : Response.error()))));
});