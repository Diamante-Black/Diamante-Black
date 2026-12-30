// Prova pergunta de genero (prova do pai no zap,
// 2026-12-30): "Qual livro de comedia vc tem ai?" e o
// cerebro disse que nao tinha nenhum com esse rotulo,
// que Sonho de Uma Noite de Verao "tem suas comedias,
// mas e peca". Sonho E comedia. Certo: caminho proprio
// com inventario + genero conhecido/etiqueta, resposta
// organizada um por linha, sem depender do cerebro.
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste";
const http = require("http");
const { servidor } = require("../server");
const { ehPerguntaGenero, generoPedido } =
  require("../lib/chat");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}

const casaFalsa = http.createServer((req, res) => {
  res.writeHead(200, { "content-type": "application/json" });
  if (!req.url.includes("nivel=so_pai"))
    return res.end(JSON.stringify({ ok: true, documentos: [] }));
  return res.end(JSON.stringify({
    ok: true,
    documentos: [
      { titulo: "Odisseia Homero", formato: "epub",
        nivel: "so_pai" },
      { titulo: "Orgulho e Preconceito Jane Austen",
        formato: "epub", nivel: "so_pai" },
      { titulo: "Drácula Bram Stoker", formato: "pdf",
        nivel: "so_pai" },
      { titulo: "Tudo Sobre o Oficial e Os Projetos",
        formato: "pdf", etiquetas: ["livro"],
        nivel: "so_pai" },
    ],
  }));
});

casaFalsa.listen(0, () => servidor.listen(0, async () => {
  const base = "http://127.0.0.1:" + servidor.address().port;
  process.env.CASA_TURQUESA_URL =
    "http://127.0.0.1:" + casaFalsa.address().port;
  process.env.DIAMANTE_BLACK_KEY = "chave-filha-de-teste";
  const admin = { "content-type": "application/json",
    "x-onix-key": "chave-admin-de-teste" };
  const post = (rota, corpo) => fetch(base + rota, {
    method: "POST", headers: admin,
    body: JSON.stringify(corpo),
  }).then(async (r) => ({ status: r.status,
    corpo: await r.json() }));
  const pergunta = (texto) => post("/chat", {
    pergunta: texto, nivel: "so_pai",
  });

  const locais = [
    ["Crime e Castigo Fiodor Dostoievski.pdf",
      ["livro", "documento"]],
    ["O Pequeno Pr Ncipe Autor Antoine de Saint Exup Ry.pdf",
      ["livro", "documento"]],
    ["Sonho de Uma Noite de Verao William Shakespeare.pdf",
      ["livro", "documento"]],
    ["O Engenhoso Fidalgo Dom Quixote de La Mancha " +
      "Miguel de Cervantes.pdf", ["livro", "documento"]],
    // Livro desconhecido do mapa, genero so na etiqueta:
    ["Contos do Medo Autor Teste.pdf", ["livro", "terror"]],
  ];
  for (const [titulo, etiquetas] of locais) {
    await post("/alimentar", {
      titulo, fonte: titulo, nivel: "so_pai", etiquetas,
      texto: "Texto inteiro do livro " + titulo + " aqui.",
    });
  }

  // Pergunta real do pai, palavra por palavra.
  const r = await pergunta("Qual livro de comédia vc tem aí ?");
  const resp = r.corpo.resposta;
  console.log("\n" + resp + "\n");
  confere("comedia: Sonho e Dom Quixote, sem cerebro",
    r.corpo.cerebro_ligado === false &&
    r.corpo.genero_pedido === "comedia" &&
    r.corpo.total_genero === 2 &&
    resp.includes("Sonho de Uma Noite de Verão") &&
    resp.includes("Dom Quixote") &&
    !resp.includes("não tenho nenhum"));
  confere("comedia organizada, um por linha, por armario",
    resp.startsWith("🎭 Livro de comédia eu tenho 2, pai:\n\n") &&
    resp.includes("🏠 Aqui no meu armário são 2:\n1. ") &&
    resp.includes("\n\n💎 E na Turquesa são 0:") &&
    resp.split("\n").filter((l) => /^\d+\. /.test(l))
      .length === 2);

  const terror = await pergunta("tem livro de terror aí?");
  confere("terror: Dracula da Turquesa + etiqueta local",
    terror.corpo.total_genero === 2 &&
    terror.corpo.total_genero_casa === 1 &&
    terror.corpo.resposta.includes("Drácula") &&
    terror.corpo.resposta.includes("Contos do Medo"));

  const romance = await pergunta(
    "quais livros de romance vc tem");
  confere("romance: Orgulho e Preconceito",
    romance.corpo.total_genero === 1 &&
    romance.corpo.resposta.includes("Orgulho e Preconceito"));

  const fabula = await pergunta("livro de fabula tem?");
  confere("fabula sem acento: Pequeno Principe",
    fabula.corpo.total_genero === 1 &&
    fabula.corpo.resposta.includes("O Pequeno Príncipe"));

  const suspense = await pergunta(
    "qual livro de suspense vc tem?");
  const respS = suspense.corpo.resposta;
  console.log("\n" + respS + "\n");
  confere("sem o genero: honesto, lista o que tem",
    suspense.corpo.total_genero === 0 &&
    respS.includes("De suspense eu não tenho nenhum") &&
    respS.includes("O que eu tenho por gênero:") &&
    respS.includes("🎭 comédia:") &&
    respS.includes("🧛 terror:") &&
    !respS.includes("Tudo Sobre o Oficial"));

  confere("nao rouba conversa sem pedido de inventario",
    !ehPerguntaGenero("o que e comedia?") &&
    !ehPerguntaGenero("esse livro e comedia ou terror?") &&
    generoPedido("Qual livro de comédia vc tem aí ?") ===
      "comedia");

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  casaFalsa.close();
  process.exit(passou === total ? 0 : 1);
}));
