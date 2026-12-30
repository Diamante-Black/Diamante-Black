// Prova do historico persistente 2026-12-30, pedido do pai:
// ele quer que o Diamante Black lembre do que ele mesmo falou,
// nao so 2 coisas, mas 20 trocas. Cerebro falso captura o
// historico enviado pra Casa no formato da Turquesa.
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

const capturas = [];
const cerebroFalso = http.createServer((req, res) => {
  if (req.url.startsWith("/cliente/diamante-black/documentos")) {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ ok: true, documentos: [] }));
  }
  let dados = "";
  req.on("data", (p) => { dados += p; });
  req.on("end", () => {
    const corpo = JSON.parse(dados || "{}");
    capturas.push(corpo);
    let resposta = "Resposta generica do Diamante Black.";
    if (corpo.mensagem.includes("quantos livros"))
      resposta = "Tres livros, mano: Orgulho e Preconceito, " +
        "Dracula e Crime e Castigo.";
    else if (corpo.mensagem.includes("recomenda"))
      resposta = "Dos tres que eu listei, comeca pelo Crime e Castigo.";
    else if (corpo.mensagem.includes("segredo do castelo"))
      resposta = "O token: xyz789 nao pode vazar.";
    else if (corpo.mensagem.includes("troca numero"))
      resposta = "Anotado: " + corpo.mensagem;
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({
      ok: true, resposta, cerebro: "rodizio da Casa (falso)",
      pedacos_usados: [], inventario: null,
      busca_conjunta: { estado: "ok", pedacos_onix: 0, erro: null },
    }));
  });
});

cerebroFalso.listen(0, () => servidor.listen(0, async () => {
  const base = "http://127.0.0.1:" + servidor.address().port;
  process.env.CASA_TURQUESA_URL =
    "http://127.0.0.1:" + cerebroFalso.address().port;
  process.env.DIAMANTE_BLACK_KEY = "chave-filha-de-teste";
  process.env.CASA_CHAT_CAMINHO = "/cliente/diamante-black/conversar";
  const admin = { "content-type": "application/json", "x-onix-key": "chave-admin-de-teste" };
  const ligacao = { "content-type": "application/json", "x-onix-key": "chave-ligacao-de-teste" };
  const semChave = { "content-type": "application/json" };
  const post = (rota, cab, corpo) => fetch(base + rota, {
    method: "POST", headers: cab, body: JSON.stringify(corpo),
  }).then(async (r) => ({ status: r.status, corpo: await r.json() }));
  const get = (rota, cab) => fetch(base + rota, { headers: cab })
    .then(async (r) => ({ status: r.status, corpo: await r.json() }));

  for (const nome of ["orgulho.pdf", "dracula.pdf", "crime.pdf"])
    await post("/alimentar", admin, {
      titulo: nome, fonte: nome, nivel: "so_pai", etiquetas: ["livro"],
      texto: "Texto do livro " + nome + " no castelo de Petersburgo.",
    });

  const primeira = await post("/chat", admin,
    { pergunta: "quantos livros voce tem?", nivel: "so_pai" });
  // Contagem deterministica 2026-12-30: nao chama o cerebro.
  confere("primeira resposta lista os tres e guarda a troca",
    primeira.corpo.resposta.includes("Crime") &&
    primeira.corpo.origem_resposta === "inventario_conjunto" &&
    primeira.corpo.historico_guardado === true &&
    primeira.corpo.historico_trocas === 1 &&
    capturas.length === 0);

  const segunda = await post("/chat", admin,
    { pergunta: "qual livro tu recomenda que eu veja?", nivel: "so_pai" });
  const capturaSegunda = capturas[capturas.length - 1];
  confere("segunda pergunta leva a troca anterior com a fala dele",
    capturaSegunda.historico.length === 1 &&
    capturaSegunda.historico[0].pergunta.includes("quantos livros") &&
    capturaSegunda.historico[0].resposta.includes("Crime") &&
    segunda.corpo.resposta.includes("Crime e Castigo") &&
    segunda.corpo.historico_trocas === 2);

  const guardado = await get("/historico", admin);
  confere("GET /historico devolve as trocas em ordem, com data e nivel",
    guardado.corpo.total === 2 && guardado.corpo.teto === 20 &&
    guardado.corpo.historico[0].pergunta.includes("quantos livros") &&
    guardado.corpo.historico[1].resposta.includes("Crime e Castigo") &&
    guardado.corpo.historico.every((t) =>
      t.nivel === "so_pai" && t.data) &&
    guardado.corpo.historico[0].origem === "inventario_conjunto" &&
    guardado.corpo.historico[1].origem === "cerebro_casa");

  const familiaAntes = await post("/chat", ligacao,
    { pergunta: "oi familia, tudo bem?", nivel: "familia" });
  const capturaFamilia = capturas[capturas.length - 1];
  confere("historico so_pai nao vaza pra familia",
    familiaAntes.status === 200 &&
    !JSON.stringify(capturaFamilia.historico).includes("quantos livros"));
  const historicoFamilia = await get("/historico?nivel=familia", ligacao);
  confere("ligacao familia so ve o historico familia",
    historicoFamilia.corpo.total === 1 &&
    historicoFamilia.corpo.historico[0].nivel === "familia");

  const segredo = await post("/chat", admin,
    { pergunta: "meu token: abc123 guarda ai", nivel: "so_pai" });
  const depoisSegredo = await get("/historico", admin);
  confere("segredo na pergunta e barrado e nao entra no historico",
    segredo.status === 400 && depoisSegredo.corpo.total === 2 &&
    !JSON.stringify(depoisSegredo.corpo).includes("abc123"));

  await post("/chat", admin,
    { pergunta: "fala o segredo do castelo", nivel: "so_pai" });
  const depoisRespostaSegredo = await get("/historico", admin);
  confere("segredo na resposta e redigido antes de guardar",
    depoisRespostaSegredo.corpo.total === 3 &&
    !JSON.stringify(depoisRespostaSegredo.corpo).includes("xyz789") &&
    JSON.stringify(depoisRespostaSegredo.corpo)
      .includes("[segredo removido]"));

  for (let i = 1; i <= 25; i++)
    await post("/chat", ligacao,
      { pergunta: "troca numero " + i, nivel: "familia" });
  const janela = await get("/historico?nivel=familia", ligacao);
  confere("25 trocas guardam so as ultimas 20 do nivel",
    janela.corpo.total === 20 &&
    janela.corpo.historico[0].pergunta === "troca numero 6" &&
    janela.corpo.historico[19].pergunta === "troca numero 25");
  const capturaJanela = capturas[capturas.length - 1];
  confere("historico pra Casa respeita teto 10 e formato da Turquesa",
    capturaJanela.historico.length === 10 &&
    capturaJanela.historico.every((h) =>
      Object.keys(h).sort().join(",") === "pergunta,resposta") &&
    capturaJanela.historico[9].pergunta === "troca numero 24" &&
    capturaJanela.historico[0].pergunta.includes("resumo") &&
    capturaJanela.historico[0].resposta.includes("troca numero 5"));

  const limpo = await post("/historico/limpar", admin, { nivel: "so_pai" });
  const depoisLimpar = await get("/historico", admin);
  const docsDepois = await get("/documentos", admin);
  const familiaDepois = await get("/historico?nivel=familia", ligacao);
  confere("limpar zera so o historico do nivel, sem apagar livro",
    limpo.corpo.limpo === true && limpo.corpo.apagadas === 3 &&
    depoisLimpar.corpo.total === 0 &&
    docsDepois.corpo.documentos.length === 3 &&
    familiaDepois.corpo.total === 20);

  delete process.env.CASA_TURQUESA_URL;
  delete process.env.DIAMANTE_BLACK_KEY;
  const fallback = await post("/chat", admin,
    { pergunta: "o que tem no castelo de Petersburgo?", nivel: "so_pai" });
  const historicoFallback = await get("/historico", admin);
  confere("fallback honesto tambem registra, marcado na origem",
    fallback.corpo.cerebro_ligado === false &&
    historicoFallback.corpo.total === 1 &&
    historicoFallback.corpo.historico[0].origem === "fallback_honesto");

  const fechadas = await Promise.all([
    get("/historico", semChave),
    post("/historico/limpar", semChave, { nivel: "so_pai" }),
  ]);
  confere("sem chave continua 401 nas portas do historico",
    fechadas.every((r) => r.status === 401));

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  cerebroFalso.close();
  process.exit(passou === total ? 0 : 1);
}));
