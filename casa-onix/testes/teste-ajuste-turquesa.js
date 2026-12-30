// Prova do ajuste Turquesa 2026-12-30: formato exato da porta
// cliente, /documentos por nivel, /buscar com x-diamante-nivel
// e imagem_id. Cerebro falso local captura o que foi enviado.
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste";
process.env.LIGACAO_TURQUESA_KEY = "chave-ligacao-de-teste";
// Espera curta so em teste; no codigo real e 5s/15s.
process.env.CASA_CHAT_RETRY_MS = "50";
const http = require("http");
const { servidor, armario } = require("../server");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}

const capturas = [];
const cerebroFalso = http.createServer((req, res) => {
  let dados = "";
  req.on("data", (p) => { dados += p; });
  req.on("end", () => {
    const corpo = JSON.parse(dados || "{}");
    capturas.push({ url: req.url, cabecalhos: req.headers, corpo });
    const responderJson = (codigo, objeto) => {
      res.writeHead(codigo, { "content-type": "application/json" });
      res.end(JSON.stringify(objeto));
    };
    if (corpo.mensagem.includes("demora")) {
      return setTimeout(() => responderJson(200,
        { ok: true, resposta: "tarde demais" }), 400);
    }
    if (corpo.mensagem.includes("erro proposital")) {
      return responderJson(500, { ok: false, erro: "cerebro caiu no teste" });
    }
    return responderJson(200, {
      ok: true,
      resposta: "Resposta do Diamante Black de teste.",
      cerebro: "rodizio da Casa (falso)",
      memorias_usadas: [],
      pedacos_usados: [{ titulo: "crime.pdf", ordem: 0, casa_origem: "onix" }],
      busca_conjunta: { estado: "ok", pedacos_onix: 1, erro: null },
      inventario: { total: 3 },
      conversas_usadas: 0, aprendizado: null, regras_usadas: 0,
    });
  });
});

cerebroFalso.listen(0, () => servidor.listen(0, async () => {
  const base = "http://127.0.0.1:" + servidor.address().port;
  process.env.CASA_TURQUESA_URL =
    "http://127.0.0.1:" + cerebroFalso.address().port;
  process.env.DIAMANTE_BLACK_KEY = "chave-filha-de-teste";
  process.env.CASA_CHAT_CAMINHO = "/cliente/diamante-black/conversar";
  delete process.env.CASA_CHAT_TIMEOUT_MS;
  const admin = { "content-type": "application/json", "x-onix-key": "chave-admin-de-teste" };
  const ligacao = { "content-type": "application/json", "x-onix-key": "chave-ligacao-de-teste" };
  const post = (rota, cab, corpo) => fetch(base + rota, {
    method: "POST", headers: cab, body: JSON.stringify(corpo),
  }).then(async (r) => ({ status: r.status, corpo: await r.json() }));
  const get = (rota, cab) => fetch(base + rota, { headers: cab })
    .then(async (r) => ({ status: r.status, corpo: await r.json() }));

  await post("/alimentar", admin, {
    titulo: "crime.pdf", fonte: "crime.pdf", nivel: "so_pai",
    etiquetas: ["livro"],
    texto: "Raskolnikov atravessou a ponte de Petersburgo. ".repeat(80),
  });
  await post("/alimentar", admin, {
    titulo: "dracula.pdf", fonte: "dracula.pdf", nivel: "familia",
    etiquetas: ["livro"], texto: "O conde Dracula chegou ao castelo.",
  });
  await post("/alimentar", admin, {
    titulo: "aviso.txt", fonte: "aviso.txt", nivel: "publico",
    texto: "Aviso publico para todo mundo ler.",
  });
  const capaFamilia = await armario.guardarImagem({
    titulo: "dracula pagina 1", origem: "pdf", pagina: 1,
    documento_titulo: "dracula.pdf", nivel: "familia",
    impressao_digital: "capa-dracula-ajuste", dados: Buffer.from([255, 216, 255]),
  });

  const historico = Array.from({ length: 12 }, (_, i) => ({
    pergunta: "pergunta " + i, resposta: "resposta " + i,
  }));
  const conversa = await post("/chat", admin, {
    pergunta: "quem atravessou a ponte de Petersburgo?",
    nivel: "so_pai", historico,
  });
  const captura = capturas[capturas.length - 1];
  confere("cerebro chamado no caminho exato com a chave-filha",
    captura.url === "/cliente/diamante-black/conversar" &&
    captura.cabecalhos["x-diamante-black-key"] === "chave-filha-de-teste");
  confere("corpo exato: mensagem, nivel, contexto_onix e historico teto 10",
    captura.corpo.mensagem === "quem atravessou a ponte de Petersburgo?" &&
    captura.corpo.nivel === "so_pai" &&
    Array.isArray(captura.corpo.contexto_onix) &&
    captura.corpo.contexto_onix.length >= 1 &&
    captura.corpo.contexto_onix.length <= 6 &&
    captura.corpo.contexto_onix[0].titulo === "crime.pdf" &&
    captura.corpo.contexto_onix[0].trecho.length <= 2000 &&
    captura.corpo.contexto_onix[0].ordem === 0 &&
    captura.corpo.contexto_onix[0].nivel === "so_pai" &&
    captura.corpo.historico.length === 10 &&
    captura.corpo.historico[0].pergunta === "pergunta 2" &&
    !("pergunta" in captura.corpo) && !("trechos_armario_onix" in captura.corpo));
  confere("resposta lida: texto, cerebro, inventario e busca conjunta",
    conversa.corpo.resposta === "Resposta do Diamante Black de teste." &&
    conversa.corpo.cerebro_ligado === true &&
    conversa.corpo.cerebro.includes("rodizio") &&
    conversa.corpo.inventario.total === 3 &&
    conversa.corpo.busca_conjunta.estado === "ok" &&
    conversa.corpo.pedacos_usados === 1);

  const erroCerebro = await post("/chat", admin, {
    pergunta: "erro proposital na ponte de Petersburgo", nivel: "so_pai",
  });
  confere("erro ok:false vira fallback honesto com trechos",
    erroCerebro.corpo.cerebro_ligado === false &&
    erroCerebro.corpo.resposta.includes("cerebro caiu no teste") &&
    erroCerebro.corpo.resposta.includes("trechos do armário"));

  process.env.CASA_CHAT_TIMEOUT_MS = "60";
  const demora = await post("/chat", admin, {
    pergunta: "demora na ponte de Petersburgo", nivel: "so_pai",
  });
  delete process.env.CASA_CHAT_TIMEOUT_MS;
  confere("timeout vira fallback honesto com trechos",
    demora.corpo.cerebro_ligado === false &&
    demora.corpo.resposta.includes("nao respondeu") &&
    demora.corpo.resposta.includes("trechos do armário"));

  const docsAdmin = await get("/documentos", admin);
  confere("admin sem nivel ve tudo, com formato e pedacos",
    docsAdmin.corpo.documentos.length === 3 &&
    docsAdmin.corpo.documentos.every((d) =>
      d.titulo && d.formato && d.nivel &&
      typeof d.quantidade_pedacos === "number" &&
      Array.isArray(d.etiquetas)) &&
    docsAdmin.corpo.documentos.some((d) =>
      d.titulo === "crime.pdf" && d.formato === "pdf"));
  const docsLigacao = await get("/documentos?nivel=so_pai",
    { ...ligacao, "x-diamante-nivel": "so_pai" });
  // Item 4 (decisao do pai 2026-12-30): sem rebaixamento.
  confere("ligacao pedindo so_pai ve todos os niveis",
    docsLigacao.corpo.documentos.length === 3 &&
    docsLigacao.corpo.documentos.some((d) =>
      d.titulo === "crime.pdf" && d.nivel === "so_pai" &&
      d.formato === "pdf"));
  const docsPublico = await get("/documentos",
    { ...ligacao, "x-diamante-nivel": "publico" });
  confere("publico so ve publico",
    docsPublico.corpo.documentos.length === 1 &&
    docsPublico.corpo.documentos[0].titulo === "aviso.txt");

  const buscaLigacao = await post("/buscar",
    { ...ligacao, "x-diamante-nivel": "so_pai" },
    { pergunta: "ponte Petersburgo", nivel: "so_pai", limite: 6 });
  confere("buscar da ligacao com cabecalho so_pai puxa so_pai",
    buscaLigacao.corpo.achados.length >= 1 &&
    buscaLigacao.corpo.achados[0].titulo === "crime.pdf");
  const buscaFamilia = await post("/buscar",
    { ...ligacao, "x-diamante-nivel": "familia" },
    { pergunta: "conde Dracula castelo", nivel: "familia", limite: 6 });
  confere("achado ganha imagem_id quando ha imagem do documento",
    buscaFamilia.corpo.achados.length >= 1 &&
    buscaFamilia.corpo.achados[0].imagem_id === capaFamilia.imagem.id &&
    buscaFamilia.corpo.achados[0].casa_origem === "onix");

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  cerebroFalso.close();
  process.exit(passou === total ? 0 : 1);
}));
