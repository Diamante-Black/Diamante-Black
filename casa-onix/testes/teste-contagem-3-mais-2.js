// Prova 3+2=5 (2026-12-30): pai colocou O Pequeno
// Principe, marcador subiu de 2 pra 3, total esperado 5
// (3 num armario + 2 na Turquesa), mas contou 4 e a
// origem veio confusa do cerebro. Aqui: 3 livros locais
// + 2 da Casa = 5, com quantos de cada armario, nomes e
// origem certa; "Da Turquesa sao quantos" tambem e
// contagem deterministica, sem cerebro inventar origem.
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste";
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
      return res.end(JSON.stringify({ ok: false }));
    }
    res.writeHead(200, { "content-type": "application/json" });
    // Casa filtrando nivel exato: livros dela em so_pai,
    // nada em familia/publico.
    if (!req.url.includes("nivel=so_pai"))
      return res.end(JSON.stringify({ ok: true, documentos: [] }));
    return res.end(JSON.stringify({
      ok: true,
      documentos: [
        { titulo: "Orgulho e Preconceito Jane Austen",
          formato: "epub", nivel: "so_pai" },
        // Ficha sem formato/etiqueta, so pedacos: livro
        // novo nao pode sumir da classificacao.
        { titulo: "Drácula Bram Stoker", nivel: "so_pai",
          quantidade_pedacos: 320 },
        { titulo: "Regras do oficial e detalhe dos projetos",
          formato: "pdf", nivel: "so_pai" },
      ],
    }));
  }
  chamadasCerebro++;
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ ok: true,
    resposta: "Da Turquesa veio so Orgulho.",
    cerebro: "teimoso", pedacos_usados: [] }));
});

casaFalsa.listen(0, () => servidor.listen(0, async () => {
  const base = "http://127.0.0.1:" + servidor.address().port;
  process.env.CASA_TURQUESA_URL =
    "http://127.0.0.1:" + casaFalsa.address().port;
  process.env.DIAMANTE_BLACK_KEY = "chave-filha-de-teste";
  process.env.CASA_CHAT_CAMINHO = "/cliente/diamante-black/conversar";
  const admin = { "content-type": "application/json",
    "x-onix-key": "chave-admin-de-teste" };
  const post = (rota, corpo) => fetch(base + rota, {
    method: "POST", headers: admin,
    body: JSON.stringify(corpo),
  }).then(async (r) => ({ status: r.status,
    corpo: await r.json() }));

  const locais = [
    ["Crime e Castigo Fiodor Dostoievski.pdf", ["livro"]],
    ["O Pequeno Príncipe autor Antoine de Saint Exupery.pdf",
      ["livro", "documento", "pequeno", "principe"]],
    ["Dom Quixote de la Mancha Miguel de Cervantes.pdf",
      ["livro", "documento"]],
  ];
  for (const [titulo, etiquetas] of locais) {
    await post("/alimentar", {
      titulo, fonte: titulo, nivel: "so_pai", etiquetas,
      texto: "Texto inteiro do livro " + titulo + " aqui.",
    });
  }

  const total5 = await post("/chat", {
    pergunta: "quantos livros no total vc tem ai e na Turquesa?",
    nivel: "so_pai",
  });
  confere("3 daqui + 2 da Turquesa = 5 no total",
    total5.corpo.total_conjunto === 5 &&
    total5.corpo.total_armario_onix === 3 &&
    total5.corpo.total_armario_casa === 2 &&
    total5.corpo.inventario.livros_onix === 3 &&
    total5.corpo.inventario.livros_casa === 2);
  confere("resposta mostra total, cada armario e nomes",
    total5.corpo.resposta.startsWith("📚 5 livros no total, pai:") &&
    total5.corpo.resposta.includes("Aqui no meu armário são 3") &&
    total5.corpo.resposta.includes("na Turquesa são 2") &&
    total5.corpo.resposta.includes("Pequeno Príncipe") &&
    total5.corpo.resposta.includes("Dom Quixote") &&
    total5.corpo.resposta.includes("Orgulho e Preconceito") &&
    total5.corpo.resposta.includes("Drácula") &&
    !total5.corpo.resposta.includes("Regras do Oficial"));
  const origem = Object.fromEntries(
    total5.corpo.inventario.livros.map((l) =>
      [l.nome, l.origens]));
  confere("origem certa de cada livro",
    JSON.stringify(origem["Orgulho e Preconceito Jane Austen"])
      === '["Casa"]' &&
    JSON.stringify(origem["Drácula Bram Stoker"]) === '["Casa"]' &&
    Object.entries(origem).some(([nome, origens]) =>
      nome.includes("Pequeno Príncipe") &&
      JSON.stringify(origens) === '["Ônix"]'));

  const daTurquesa = await post("/chat", {
    pergunta: "Da Turquesa são quantos", nivel: "so_pai",
  });
  confere("pergunta de origem e contagem, sem cerebro",
    daTurquesa.corpo.origem_resposta === "inventario_conjunto" &&
    daTurquesa.corpo.total_conjunto === 5 &&
    daTurquesa.corpo.resposta.includes("na Turquesa são 2") &&
    chamadasCerebro === 0);

  casaFalha = true;
  const semCasa = await post("/chat", {
    pergunta: "quantos livros vc tem?", nivel: "so_pai",
  });
  confere("um lado sem responder avisa honesto, nao conta calado",
    semCasa.corpo.origem_resposta === "inventario_local" &&
    semCasa.corpo.total_conjunto === 3 &&
    semCasa.corpo.total_armario_casa === null &&
    semCasa.corpo.resposta.includes("não respondeu agora") &&
    semCasa.corpo.resposta.includes("Pequeno Príncipe"));
  casaFalha = false;

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  casaFalsa.close();
  process.exit(passou === total ? 0 : 1);
}));
