// Offline-Cache: immer zuerst frisch aus dem Netz holen (so kommen Änderungen sofort an),
// ohne Netz greift die zuletzt gespeicherte Fassung.
const CACHE = "kochbuch-v13";
const SHELL = ["./", "index.html", "app.js", "plan.js", "auto.js", "teilen.js", "rechner.js", "schnell.js", "bestellen.js", "tagebuch.js", "sync.js", "lebensmittel.json", "style.css", "manifest.webmanifest", "icon-192.png", "icon-512.png", "daten.json"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => fetch(new Request(u, { cache: "reload" })).then(r => r.ok && c.put(u, r)).catch(() => {})))));
  self.skipWaiting();
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(c =>
      fetch(req, { cache: "no-cache" })
        .then(r => { if (r.ok) c.put(req, r.clone()); return r; })
        .catch(() => c.match(req, { ignoreSearch: true }))
    )
  );
});
