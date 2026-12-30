// Prova da ficha de inventario 2026-12-30: no Poco, depois
// do item 4 e do historico, a contagem respondeu so os
// livros da Casa e Crime e Castigo (so_pai aqui) ficou fora,
// porque a contagem mandava contexto_onix vazio. Agora a
// ficha do armario do Onix vai como primeiro item.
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
let casaDocumentosFalha = false;
const cerebroFalso = http.createServer((req, res) => {
  if (req.url.startsWith("/cliente/diamante-black/documentos")) {
    capturas.push({ documentos_url: req.url, headers: req.headers });
    if (casaDocumentosFalha) {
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
        { titulo: "crime e castigo fiodor dostoievski", formato: "pdf", nivel: "so_pai" },
        { titulo: "Regras do oficial e detalhe dos projetos", formato: "txt", nivel: "so_pai" },
      ],
    }));
  }
  let dados = "";
  req.on("data", (p) => { dados += p; });
  req.on("end", () => {
    const corpo = JSON.parse(dados || "{}");
    capturas.push(corpo);
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({
      ok: true, resposta: "Resposta do Diamante Black.",
      cerebro: "rodizio da Casa (falso)", pedacos_usados: [],
      inventario: null,
      busca_conjunta: { estado: "falhou", pedacos_onix: 0, erro: "teste" },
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
  const post = (rota, cab, corpo) => fetch(base + rota, {
    method: "POST", headers: cab, body: JSON.stringify(corpo),
  }).then(async (r) => ({ status: r.status, corpo: await r.json() }));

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

  // Contagem deterministica 2026-12-30: a resposta sai do
  // inventario conjunto, sem depender do cerebro obedecer
  // a ficha. As assercoes antigas da ficha viraram conta.
  const contagem = await post("/chat", admin,
    { pergunta: "quantos livros voce tem?", nivel: "so_pai" });
  confere("contagem deterministica dos dois armarios como um so",
    contagem.corpo.origem_resposta === "inventario_conjunto" &&
    contagem.corpo.cerebro_ligado === false &&
    contagem.corpo.total_conjunto === 3);
  confere("juncao: 2 da Casa + 1 local = 3 livros, sem duplicar",
    contagem.corpo.resposta.includes("Orgulho e Preconceito") &&
    contagem.corpo.resposta.includes("Drácula") &&
    contagem.corpo.resposta.includes("Crime e Castigo") &&
    contagem.corpo.inventario.livros.length === 3 &&
    contagem.corpo.inventario.livros.some((d) =>
      d.nome.includes("Crime e Castigo") &&
      d.origens.join("+") === "Casa+Ônix"));
  confere("documento que nao e livro fora da conta de livros",
    !contagem.corpo.resposta.includes("Regras") &&
    !contagem.corpo.resposta.includes("Anotacao") &&
    contagem.corpo.inventario.total_documentos === 5);
  confere("cerebro nao chamado na contagem deterministica",
    capturas.every((c) => c.documentos_url));

  const docsResp = await post("/chat", admin,
    { pergunta: "quais documentos tem ai?", nivel: "so_pai" });
  confere("contagem de documentos tambem e conjunta",
    docsResp.corpo.total_conjunto === 5 &&
    docsResp.corpo.resposta.includes("Regras do Oficial") &&
    docsResp.corpo.resposta.includes("Anotacao do Pai"));

  const familia = await post("/chat", ligacao,
    { pergunta: "quantos livros voce tem?", nivel: "familia" });
  confere("conta familia nao vaza livro so_pai",
    familia.corpo.total_conjunto === 0 &&
    !familia.corpo.resposta.includes("Crime"));

  casaDocumentosFalha = true;
  const semCasa = await post("/chat", admin,
    { pergunta: "quantos livros voce tem?", nivel: "so_pai" });
  confere("Casa nao responde: conta so local avisando honestamente",
    semCasa.corpo.origem_resposta === "inventario_local" &&
    semCasa.corpo.total_conjunto === 1 &&
    semCasa.corpo.resposta.includes("Crime e Castigo") &&
    semCasa.corpo.resposta.includes("não respondeu agora"));
  casaDocumentosFalha = false;

  await post("/chat", admin,
    { pergunta: "quem e o Raskolnikov de Petersburgo?", nivel: "so_pai" });
  const normal = capturas[capturas.length - 1];
  confere("pergunta normal continua levando trechos do livro",
    normal.contexto_onix.length >= 1 &&
    normal.contexto_onix[0].titulo.includes("crime-e-castigo") &&
    normal.contexto_onix[0].trecho.includes("Raskolnikov"));

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  cerebroFalso.close();
  process.exit(passou === total ? 0 : 1);
}));
