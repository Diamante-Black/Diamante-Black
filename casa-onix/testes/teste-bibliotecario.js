// Prova do bibliotecario (ordem do pai, 2026-12-30):
// o organizador dos armarios mora dentro da casa do
// Onix, em arquivo proprio (lib/bibliotecario.js),
// sem projeto/e-mail/variavel nova. Ele cuida so de
// inventario, contagem, genero, origem e formato
// organizado; chat e WhatsApp chamam ele.
const http = require("http");
const bibliotecario = require("../lib/bibliotecario");
const chat = require("../lib/chat");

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

casaFalsa.listen(0, async () => {
  process.env.CASA_TURQUESA_URL =
    "http://127.0.0.1:" + casaFalsa.address().port;
  process.env.DIAMANTE_BLACK_KEY = "chave-filha-de-teste";
  const locais = [
    "Crime e Castigo Fiodor Dostoievski.pdf",
    "O Pequeno Pr Ncipe Autor Antoine de Saint Exup Ry.pdf",
    "Sonho de Uma Noite de Verao William Shakespeare.pdf",
    "O Engenhoso Fidalgo Dom Quixote de La Mancha " +
      "Miguel de Cervantes.pdf",
  ].map((titulo) => ({
    titulo, fonte: titulo, nivel: "so_pai",
    etiquetas: ["livro", "documento"],
  }));
  const armario = {
    documentosPorNivel: async () => locais,
    registrarTrocaChat: async () =>
      ({ guardada: true, total: 1 }),
  };

  confere("chat chama o bibliotecario oficial",
    chat.bibliotecario === bibliotecario &&
    typeof bibliotecario.responderContagem === "function" &&
    typeof bibliotecario.responderGenero === "function" &&
    typeof bibliotecario.inventarioConjunto === "function");

  const contagem = await bibliotecario.responderContagem(
    armario, "quantos livros no total vc tem?", "so_pai");
  console.log("\n" + contagem.resposta + "\n");
  confere("contagem: 7 total, aqui 4, Turquesa 3, organizado",
    contagem.total_conjunto === 7 &&
    contagem.total_armario_onix === 4 &&
    contagem.total_armario_casa === 3 &&
    contagem.resposta.startsWith(
      "📚 7 livros no total, pai:\n\n") &&
    contagem.resposta.includes(
      "\n\n💎 E na Turquesa são 3:\n5. ") &&
    !contagem.resposta.includes("Tudo Sobre o Oficial"));

  const genero = await bibliotecario.responderGenero(
    armario, "Qual livro de comédia vc tem aí ?", "so_pai");
  console.log("\n" + genero.resposta + "\n");
  confere("genero: Sonho e Dom Quixote sao comedia",
    genero.total_genero === 2 &&
    genero.resposta.includes("Sonho de Uma Noite de Verão") &&
    genero.resposta.includes("Dom Quixote") &&
    genero.cerebro_ligado === false);

  const inv = await bibliotecario.inventarioConjunto(
    locais, "so_pai");
  confere("inventario: origem e genero por livro",
    inv.livros.length === 7 &&
    inv.livrosOnix.length === 4 &&
    inv.livrosCasa.length === 3 &&
    inv.livros.find((l) => l.nome.includes("Drácula"))
      .generos.includes("terror"));

  confere("deteccao do jeito do pai, sem roubar conversa",
    bibliotecario.ehContagem("quantos livros vc tem") &&
    bibliotecario.ehPerguntaGenero(
      "Qual livro de comédia vc tem aí ?") &&
    !bibliotecario.ehPerguntaGenero("o que e comedia?"));

  console.log("\n" + passou + "/" + total + " provas passaram");
  casaFalsa.close();
  process.exit(passou === total ? 0 : 1);
});
