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
const cerebroFalso = http.createServer((req, res) => {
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

  await post("/chat", admin,
    { pergunta: "quantos livros voce tem?", nivel: "so_pai" });
  const contagem = capturas[capturas.length - 1];
  const ficha = contagem.contexto_onix[0] || {};
  confere("contagem de livros leva ficha do armario como 1o item",
    contagem.contexto_onix.length >= 1 &&
    ficha.titulo === "Inventário do armário do Ônix" &&
    ficha.ordem === 0 && ficha.nivel === "so_pai");
  confere("ficha traz o livro local so_pai e o total",
    ficha.trecho.includes("crime e castigo fiodor dostoievski") &&
    ficha.trecho.includes("1 livro(s)") &&
    ficha.trecho.includes("armario do Onix tem 1"));
  confere("ficha separa documento que nao e livro",
    ficha.trecho.includes("anotacao do pai") &&
    ficha.trecho.includes("nao sao livros") &&
    ficha.trecho.includes("documento de regras nao e livro"));
  confere("contexto respeita tetos da Turquesa (6 x 2000)",
    contagem.contexto_onix.length <= 6 &&
    contagem.contexto_onix.every((c) =>
      Object.keys(c).sort().join(",") === "nivel,ordem,titulo,trecho" &&
      c.trecho.length <= 2000));

  await post("/chat", admin,
    { pergunta: "quais documentos tem ai?", nivel: "so_pai" });
  const docsCaptura = capturas[capturas.length - 1];
  confere("contagem de documentos tambem leva a ficha",
    docsCaptura.contexto_onix[0].titulo ===
      "Inventário do armário do Ônix" &&
    docsCaptura.contexto_onix[0].trecho
      .includes("2 documento(s) no total") &&
    docsCaptura.contexto_onix[0].trecho
      .includes("armario do Onix tem 2"));

  await post("/chat", ligacao,
    { pergunta: "quantos livros voce tem?", nivel: "familia" });
  const familia = capturas[capturas.length - 1];
  confere("ficha familia nao vaza livro so_pai",
    familia.contexto_onix[0].nivel === "familia" &&
    !familia.contexto_onix[0].trecho.includes("crime e castigo") &&
    familia.contexto_onix[0].trecho.includes("0 livro(s)"));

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
