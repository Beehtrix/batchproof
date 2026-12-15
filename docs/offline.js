// Cache only the public application shell. Saved scenarios stay in local storage.
const scope = self.registration.scope;
const cacheName = "batchproof-shell-v1:" + scope;
const files = [
  "./",
  "app.mjs",
  "home.mjs",
  "factory.mjs",
  "home.css",
  "challenge.mjs",
  "dispatch.mjs",
  "library.mjs",
  "playback.mjs",
  "solver.mjs",
  "stress.mjs",
  "studio.css",
  "style.css",
  "worker.mjs",
  "monitor.mjs",
  "readings.mjs",
  "windows.mjs",
  "trend.mjs",
  "lab.mjs",
  "lab.css",
  "bearing.mjs",
  "benchmark.json",
  "maintenance.css",
  "maintenance.mjs",
  "vibration.mjs",
  "plot.mjs",
  "sample-vibration.csv",
];
const allowed = new Set(files.map((path) => new URL(path, scope).href));
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(cacheName).then((cache) => cache.addAll([...allowed])),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (request.mode === "navigate") {
    url.search = "";
    if (url.href === new URL("index.html", scope).href) url.href = scope;
  }
  if (!allowed.has(url.href)) return;
  const cache = caches.open(cacheName);
  const response = fetch(request);
  event.waitUntil(
    response
      .then(async (result) => {
        if (result.ok && !result.redirected) {
          const copy = result.clone();
          await (await cache).put(url.href, copy);
        }
      })
      .catch(() => {}),
  );
  event.respondWith(
    response.catch(async () => {
      const saved = await (await cache).match(url.href);
      return saved || Response.error();
    }),
  );
});
