// Service worker: guarda o aplicativo e a base para funcionar offline.
// __VERSAO__ é trocado pelo commit na publicação (GitHub Actions).
const APP = "atas-app-__VERSAO__";
const BASE = "atas-base";
const ARQUIVOS = [
  "./", "index.html", "css/app.css", "js/app.js", "js/dados.js", "js/ui.js",
  "vendor/sqlite-wasm/sqlite3.mjs", "vendor/sqlite-wasm/sqlite3.wasm", "manifest.webmanifest",
  "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png",
  "fonts/ibm-plex-sans-latin-400-normal.woff2", "fonts/ibm-plex-sans-latin-500-normal.woff2",
  "fonts/ibm-plex-sans-latin-600-normal.woff2", "fonts/ibm-plex-sans-latin-700-normal.woff2",
  "fonts/ibm-plex-mono-latin-400-normal.woff2", "fonts/ibm-plex-mono-latin-500-normal.woff2",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(APP).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== APP && k !== BASE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // meta.json: sempre tenta a rede (é o que anuncia uma base nova)
  if (url.pathname.endsWith("/dados/meta.json")) {
    e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(BASE).then((x) => x.put("dados/meta.json", c)); return r; })
      .catch(() => caches.open(BASE).then((x) => x.match("dados/meta.json"))));
    return;
  }
  // a base: uma cópia por versão (?v=...), guardada até sair outra
  if (url.pathname.endsWith("/dados/atas.db.gz")) {
    e.respondWith(caches.open(BASE).then(async (c) => {
      const achado = await c.match(e.request);
      if (achado) return achado;
      const r = await fetch(e.request);
      if (r.ok) {
        for (const k of await c.keys()) if (k.url.includes("atas.db.gz") && k.url !== e.request.url) await c.delete(k);
        await c.put(e.request, r.clone());
      }
      return r;
    }));
    return;
  }
  // aplicativo: responde do cache e atualiza em segundo plano
  e.respondWith(caches.open(APP).then(async (c) => {
    const achado = await c.match(e.request, { ignoreSearch: true });
    const rede = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => achado);
    return achado || rede;
  }));
});
