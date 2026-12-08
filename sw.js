const CACHE_NAME = "sportlehrer-cache-v12";
const FILES_TO_CACHE = ["./", "./index.html"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(FILES_TO_CACHE)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

// Sofort aus dem Cache antworten (funktioniert in der Halle ohne Netz), im Hintergrund die neue Version holen.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  // Update-Prüfung der Seite (?updcheck=…): direkt ans Netz, nichts im Cache ablegen
  if (url.searchParams.has("updcheck")) return;
  const isPage = req.mode === "navigate";
  // Nach Tippen aufs Update-Banner (?fresh=…): Seite frisch vom Netz holen statt aus dem Cache
  if (isPage && url.searchParams.has("fresh")) {
    event.respondWith(
      fetch(req, { cache: "no-cache" })
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(url.origin + url.pathname, copy));
          }
          return response;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((cached) => cached || caches.match("./index.html")))
    );
    return;
  }
  event.respondWith(
    caches.match(req, { ignoreSearch: isPage }).then((cached) => {
      // no-cache: am HTTP-Zwischenspeicher des Browsers vorbei (GitHub Pages: max-age=600)
      const fetchPromise = fetch(req, { cache: "no-cache" })
        .then((response) => {
          // Nur gültige Antworten speichern – sonst würde eine Fehlerseite die App im Cache ersetzen
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return response;
        })
        .catch(() => cached || (isPage ? caches.match("./index.html") : Response.error()));
      if (cached) {
        event.waitUntil(fetchPromise.catch(() => {}));
        return cached;
      }
      return fetchPromise;
    })
  );
});
