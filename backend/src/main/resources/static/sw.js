const CACHE_NAME = "kisanshare-offline-v4";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./karnataka-data.js",
  "./app.js",
  "./manifest.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => null)
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const reqUrl = event.request.url;
  if (
    reqUrl.includes("openstreetmap.org") ||
    reqUrl.includes("openstreetmap.fr") ||
    reqUrl.includes("arcgisonline.com") ||
    reqUrl.includes("project-osrm.org")
  ) {
    return; // Let the browser fetch live map tiles and routes directly
  }
  const url = new URL(reqUrl);
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(fetch(event.request));
    return;
  }
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200 && event.request.method === "GET") {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
