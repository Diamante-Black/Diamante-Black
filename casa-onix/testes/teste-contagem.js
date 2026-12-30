// Prova da contagem deterministica 2026-12-30: no Poco,
// mesmo com a ficha conjunta, o cerebro respondeu so os
// livros da Casa, com Regras como livro e Crime e Castigo
// fora. Agora a contagem sai do inventario conjunto, sem
// depender do cerebro. O cerebro falso aqui e teimoso de
// proposito: se for chamado na contagem, responde errado.
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste";
process.env.LIGACAO_TURQUESA_KEY = "chave-ligacao-de-teste";
const http = require("http");
const { servidor } = require("../server");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}

let casaFalha = false;
let chamadasCerebro = 0;
const casaFalsa = http.createServer((req, res) => {
  if (req.url.startsWith("/cliente/diamante-black/documentos")) {
    if (casaFalha) {
      res.writeHead(500, { "content-type": "application/json" });
      return res.end(JSON.stringify({ ok: false, erro: "casa caiu" }));
    }
    res.writeHead(200, { "content-type": "application/json" });
    if (!req.url.includes("nivel=so_pai"))
      return res.end(JSON.stringify({ ok: true, documentos: [] }));
    return res.end(JSON.stringify({
      ok: true,
      documentos: [
        { titulo: "Orgulho e Preconceito", formato: "epub", nivel: "so_pai" },
        { titulo: "Drácula", formato: "pdf", nivel: "so_pai" },
        { titulo: "Regras do oficial e detalhe dos projetos", formato: "pdf", nivel: "so_pai" },
      ],
    }));
  }
  chamadasCerebro++;
  let dados = "";
  req.on("data", (p) => { dados += p; });
  req.on("end", () => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({
      ok: true,
      resposta: "Tres livros: Orgulho, Dracula e Regras.",
      cerebro: "teimoso", pedacos_usados: [], inventario: null,
    }));
  });
});

casaFalsa.listen(0, () => servidor.listen(0, async () => {
  const base = "http://127.0.0.1:" + servidor.address().port;
  process.env.CASA_TURQUESA_URL =
    "http://127.0.0.1:" + casaFalsa.address().port;
  process.env.DIAMANTE_BLACK_KEY = "chave-filha-de-teste";
  process.env.CASA_CHAT_CAMINHO = "/cliente/diamante-black/conversar";
  const admin = { "content-type": "application/json", "x-onix-key": "chave-admin-de-teste" };
  const post = (rota, cab, corpo) => fetch(base + rota, {
    method: "POST", headers: cab, body: JSON.stringify(corpo),
  }).then(async (r) => ({ status: r.status, corpo: await r.json() }));
  const get = (rota, cab) => fetch(base + rota, { headers: cab })
    .then(async (r) => ({ status: r.status, corpo: await r.json() }));

  await post("/alimentar", admin, {
    titulo: "crime-e-castigo-fiodor-dostoievski.pdf",
    fonte: "crime-e-castigo-fiodor-dostoievski.pdf",
    nivel: "so_pai", etiquetas: ["livro"],
    texto: "Raskolnikov andava por Petersburgo com o machado.",
  });
  await post("/alimentar", admin, {
    titulo: "anotacao-do-pai.txt", fonte: "anotacao-do-pai.txt",
    nivel: "so_pai", etiquetas: [],
    texto: "Anotacao solta do pai, documento e nao livro.",
  });

  const frases = [
    "Quanto livro o pai deu pra vc estudar filho",
    "quantos livro tu tem",
    "quais livros",
    "lista os livros",
  ];
  let ultima = null;
  for (const frase of frases) {
    ultima = await post("/chat", admin,
      { pergunta: frase, nivel: "so_pai" });
    confere("entende do jeito do pai: " + frase,
      ultima.corpo.total_conjunto === 3 &&
      ultima.corpo.origem_resposta === "inventario_conjunto");
  }
  confere("resposta deterministica lista exatamente os 3 certos",
    ultima.corpo.resposta ===
      "Três livros, pai: Orgulho e Preconceito, Drácula e " +
      "Crime e Castigo Fiodor Dostoievski. " +
      "Aqui no meu armário são 1 (Crime e Castigo Fiodor " +
      "Dostoievski) e na Turquesa são 2 (Orgulho e " +
      "Preconceito e Drácula)." &&
    !ultima.corpo.resposta.includes("Regras") &&
    ultima.corpo.cerebro_ligado === false &&
    ultima.corpo.inventario.total_livros === 3 &&
    ultima.corpo.inventario.total_documentos === 5);
  confere("cerebro teimoso nao foi chamado na contagem",
    chamadasCerebro === 0);
  confere("historico registrou a troca da contagem",
    ultima.corpo.historico_guardado === true &&
    ultima.corpo.historico_trocas === frases.length);
  const guardado = await get("/historico", admin);
  confere("historico guarda pergunta do pai e resposta certa",
    guardado.corpo.historico[0].pergunta.includes("Quanto livro") &&
    guardado.corpo.historico[0].resposta.includes("Crime e Castigo") &&
    guardado.corpo.historico[0].origem === "inventario_conjunto");

  const docs = await post("/chat", admin,
    { pergunta: "quantos documentos tem ai?", nivel: "so_pai" });
  confere("contagem de documentos continua conjunta, Regras dentro",
    docs.corpo.total_conjunto === 5 &&
    docs.corpo.resposta.includes("Regras do Oficial") &&
    docs.corpo.resposta.includes("Anotacao do Pai"));

  casaFalha = true;
  const semCasa = await post("/chat", admin,
    { pergunta: "quantos livros voce tem?", nivel: "so_pai" });
  confere("Casa falhando: so local, com aviso honesto",
    semCasa.corpo.total_conjunto === 1 &&
    semCasa.corpo.origem_resposta === "inventario_local" &&
    semCasa.corpo.resposta.includes("Crime e Castigo") &&
    semCasa.corpo.resposta.includes("não respondeu agora") &&
    !semCasa.corpo.resposta.includes("Orgulho"));
  casaFalha = false;

  await post("/alimentar", admin, {
    titulo: "as-regras-do-jogo.pdf", fonte: "as-regras-do-jogo.pdf",
    nivel: "so_pai", etiquetas: ["livro"],
    texto: "Romance literario com regras no titulo, etiqueta livro.",
  });
  const comRegrasLiterario = await post("/chat", admin,
    { pergunta: "quantos livros voce tem?", nivel: "so_pai" });
  confere("etiqueta livro salva titulo literario com regras",
    comRegrasLiterario.corpo.total_conjunto === 4 &&
    comRegrasLiterario.corpo.resposta
      .includes("As Regras do Jogo") &&
    !comRegrasLiterario.corpo.resposta.includes("Regras do Oficial"));

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  casaFalsa.close();
  process.exit(passou === total ? 0 : 1);
}));
