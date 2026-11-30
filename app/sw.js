// Offline-Cache: App-Dateien sofort aus dem Cache, Daten zuerst aus dem Netz (sonst Cache).
const CACHE = "kochbuch-v2";
const SHELL = ["./", "index.html", "app.js", "style.css", "manifest.webmanifest", "icon-192.png", "icon-512.png", "daten.json"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  const netFirst = req.url.includes("daten.json");
  e.respondWith(
    caches.open(CACHE).then(async c => {
      const hit = await c.match(req, { ignoreSearch: true });
      const fetched = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; });
      if (netFirst) return fetched.catch(() => hit);
      if (hit) { fetched.catch(() => {}); return hit; }
      return fetched;
    })
  );
});
