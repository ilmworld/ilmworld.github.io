// Mr. Pasto – funcionamento sem internet.
// Guarda só os arquivos do próprio app. Chamadas ao banco (Firebase) nunca passam por aqui.
const CACHE = "mrpasto-v1";
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(["./", "index.html", "config.js", "manifest.webmanifest"]).catch(() => null)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("mrpasto-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin) return;                    // Firebase e outros: sempre direto
  // rede primeiro (versão nova quando houver internet); sem internet, a cópia guardada
  e.respondWith(fetch(r).then(resp => {
    if (resp && resp.ok) { const cp = resp.clone(); caches.open(CACHE).then(c => c.put(r, cp)); }
    return resp;
  }).catch(() => caches.match(r).then(m => m || (r.mode === "navigate" ? caches.match("index.html") : Response.error()))));
});
