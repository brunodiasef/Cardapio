// Service worker: deixa o cardápio abrir rápido e funcionar com sinal fraco.
// Tudo vai à rede primeiro (perguntando ao servidor se mudou), para o cliente
// sempre ver preço e foto atualizados. O cache só entra sem sinal ou com rede lenta.
const VERSAO = "cardapio-v5";
const FOTOS_DO_BANCO = "cardapio-fotos"; // pacotes de fotos do Firestore (guardados por js/dados.js)
const ESPERA_FOTO = 3000; // ms antes de mostrar a foto guardada
const ESSENCIAIS = ["./", "index.html", "css/base.css", "css/app.css", "js/app.js", "js/dados.js", "js/util.js", "js/config.js", "js/pedidos.js", "js/firebase.js", "js/icones.js", "data/menu.json", "img/icone.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ESSENCIAIS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((chaves) => Promise.all(chaves.filter((k) => k !== VERSAO && k !== FOTOS_DO_BANCO).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Painéis, autenticação e serviços externos (Firebase etc.) nunca passam pelo cache
  if (url.pathname.endsWith("admin.html") || url.pathname.endsWith("garcom.html") || url.pathname.includes("/auth/")) return;
  if (url.origin !== location.origin && !/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) return;

  const ehFoto = req.destination === "image";
  const daRede = fetch(req, { cache: "no-cache" }).then((resp) => {
    if (resp.ok && url.origin === location.origin) {
      const copia = resp.clone();
      caches.open(VERSAO).then((c) => c.put(req, copia));
    }
    return resp;
  });
  if (!ehFoto) {
    e.respondWith(daRede.catch(() => caches.match(req)));
    return;
  }
  // Foto: espera a rede um pouco; se demorar ou falhar, mostra a guardada
  const guardada = () => caches.match(req);
  const lenta = new Promise((ok) => setTimeout(ok, ESPERA_FOTO)).then(guardada).then((r) => r || daRede);
  e.respondWith(Promise.race([daRede, lenta]).catch(() => guardada().then((r) => r || Response.error())));
});
