// PAHUNCH service worker: network-first, falls back to cache when offline. Never touches API calls.
const CACHE = "pahunch-v1";
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["index.html", "assets/css/styles.css"])).catch(() => {})); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const r = e.request; if (r.method !== "GET") return;
  const u = new URL(r.url); if (u.origin !== location.origin || u.pathname.startsWith("/.netlify/")) return;
  e.respondWith(fetch(r).then((res) => { if (res.ok && res.status === 200) { const cp = res.clone(); caches.open(CACHE).then((c) => c.put(r, cp)).catch(() => {}); } return res; })
    .catch(() => caches.match(r).then((m) => m || caches.match("index.html"))));
});
