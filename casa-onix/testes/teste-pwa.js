// Prova do PWA (2026-12-30, pedido do pai): manifest valido
// com a cara do Diamante Black em 512 e 192, tela ligando o
// manifest, icones servidos GET e HEAD, service worker sem
// cache, health e chat intactos.
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste";
process.env.LIGACAO_TURQUESA_KEY = "chave-ligacao-de-teste";
const fs = require("fs");
const path = require("path");
const { servidor } = require("../server");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}
function tamanhoPng(arquivo) {
  const dados = fs.readFileSync(arquivo);
  return {
    assinatura: dados.slice(1, 4).toString() === "PNG",
    largura: dados.readUInt32BE(16),
    altura: dados.readUInt32BE(20),
  };
}

servidor.listen(0, async () => {
  const base = "http://127.0.0.1:" + servidor.address().port;
  const publico = path.join(__dirname, "..", "public");

  const manifestResp = await fetch(base + "/manifest.webmanifest");
  const manifest = await manifestResp.json();
  confere("manifest responde 200 com nome Diamante Black",
    manifestResp.status === 200 && manifest.name === "Diamante Black" &&
    manifest.short_name === "Diamante Black" &&
    manifest.start_url === "/" && manifest.display === "standalone");
  confere("manifest tem icones 512 e 192, any e maskable",
    manifest.icons.some((i) => i.sizes === "512x512" && i.purpose === "any") &&
    manifest.icons.some((i) => i.sizes === "192x192" && i.purpose === "any") &&
    manifest.icons.some((i) => i.sizes === "512x512" && i.purpose === "maskable") &&
    manifest.icons.some((i) => i.sizes === "192x192" && i.purpose === "maskable"));

  const icone512 = tamanhoPng(path.join(publico, "icone-512.png"));
  const icone192 = tamanhoPng(path.join(publico, "icone-192.png"));
  const mascara512 = tamanhoPng(path.join(publico, "icone-maskable-512.png"));
  confere("icone 512 existe e e 512x512 de verdade",
    icone512.assinatura && icone512.largura === 512 && icone512.altura === 512);
  confere("icone 192 e maskable 512 no tamanho certo",
    icone192.largura === 192 && icone192.altura === 192 &&
    mascara512.largura === 512 && mascara512.altura === 512);

  const tela = await fetch(base + "/").then((r) => r.text());
  confere("tela liga manifest, tema e icone",
    tela.includes('rel="manifest" href="/manifest.webmanifest"') &&
    tela.includes('name="theme-color"') &&
    tela.includes('rel="apple-touch-icon"') &&
    tela.includes("serviceWorker"));
  confere("tela continua com chave salva e chat",
    tela.includes("Salvar chave") && tela.includes("Chat — converse com Diamante Black"));

  for (const caminho of ["/icone-512.png", "/icone-192.png",
    "/icone-maskable-512.png", "/manifest.webmanifest", "/sw.js"]) {
    const get = await fetch(base + caminho);
    const head = await fetch(base + caminho, { method: "HEAD" });
    confere(caminho + " servido 200 em GET e HEAD",
      get.status === 200 && head.status === 200 &&
      (await head.text()) === "");
  }

  const sw = await fetch(base + "/sw.js").then((r) => r.text());
  confere("service worker rede primeiro, sem guardar cache",
    sw.includes("fetch(evento.request)") &&
    !sw.includes("caches.match") && !sw.includes("cache.put") &&
    sw.includes("caches.delete"));

  const iconeServido = Buffer.from(
    await fetch(base + "/icone-512.png").then((r) => r.arrayBuffer()));
  confere("icone 512 servido e o PNG da cara, igual ao arquivo",
    iconeServido.equals(fs.readFileSync(path.join(publico, "icone-512.png"))) &&
    iconeServido.readUInt32BE(16) === 512);

  const saude = await fetch(base + "/health").then((r) => r.json());
  confere("health intacto", saude.ok === true && saude.casa === "onix");

  const chatSemChave = await fetch(base + "/chat", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ pergunta: "oi" }),
  });
  confere("chat sem chave continua 401", chatSemChave.status === 401);

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  process.exit(passou === total ? 0 : 1);
});
