// Service worker: deixa o cardápio abrir rápido e funcionar com sinal fraco.
// Páginas e dados: rede primeiro (preço sempre atualizado), cache como reserva.
// Fotos: cache primeiro.
const VERSAO = "cardapio-v1";
const ESSENCIAIS = ["./", "index.html", "css/base.css", "css/app.css", "js/app.js", "js/dados.js", "js/util.js", "js/config.js", "data/menu.json", "img/icone.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ESSENCIAIS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((chaves) => Promise.all(chaves.filter((k) => k !== VERSAO).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // O painel e a autenticação nunca passam pelo cache
  if (url.pathname.endsWith("admin.html") || url.pathname.includes("/auth/")) return;

  const ehFoto = req.destination === "image";
  if (ehFoto) {
    e.respondWith(
      caches.match(req).then((cache) => cache || fetch(req).then((resp) => {
        if (resp.ok || resp.type === "opaque") {
          const copia = resp.clone();
          caches.open(VERSAO).then((c) => c.put(req, copia));
        }
        return resp;
      })),
    );
    return;
  }

  e.respondWith(
    fetch(req)
      .then((resp) => {
        if (resp.ok && url.origin === location.origin) {
          const copia = resp.clone();
          caches.open(VERSAO).then((c) => c.put(req, copia));
        }
        return resp;
      })
      .catch(() => caches.match(req)),
  );
});
