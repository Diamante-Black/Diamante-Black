// PWA da casa do Onix (2026-12-30): service worker so pra
// instalar o app. Estrategia rede primeiro, SEM cache nenhum:
// nunca guarda pagina, tela nem resposta, pra o Poco nunca
// ficar preso em tela velha depois de deploy (ja aconteceu).
// Se a rede falhar, falha honesto igual sem service worker.
self.addEventListener("install", (evento) => {
  evento.waitUntil(self.skipWaiting());
});
self.addEventListener("activate", (evento) => {
  evento.waitUntil((async () => {
    // Apaga qualquer cache que um dia exista: nada guardado.
    const nomes = await caches.keys();
    await Promise.all(nomes.map((nome) => caches.delete(nome)));
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", (evento) => {
  // Rede primeiro e so rede: nao le nem guarda cache.
  evento.respondWith(fetch(evento.request));
});
