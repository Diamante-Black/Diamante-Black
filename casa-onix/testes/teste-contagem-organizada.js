// Prova contagem organizada (pedido do pai, 2026-12-30):
// resposta real veio "batalhada", 8 livros corridos numa
// linha, com "Tudo Sobre o Oficial e Os Projetos"
// contado como livro. Certo: 7 no total, aqui 4, na
// Turquesa 3, um por linha, emoji, linha em branco
// entre secoes, nome limpo sem "Pr Ncipe"/"Exup Ry".
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste";
const http = require("http");
const { servidor } = require("../server");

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
      // Regras/projetos com PDF E etiqueta livro:
      // nunca conta como livro.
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

  const locais = [
    "Crime e Castigo Fiodor Dostoievski.pdf",
    "O Pequeno Pr Ncipe Autor Antoine de Saint Exup Ry.pdf",
    "Sonho de Uma Noite de Verao William Shakespeare.pdf",
    "O Engenhoso Fidalgo Dom Quixote de La Mancha " +
      "Miguel de Cervantes.pdf",
  ];
  for (const titulo of locais) {
    await post("/alimentar", {
      titulo, fonte: titulo, nivel: "so_pai",
      etiquetas: ["livro", "documento"],
      texto: "Texto inteiro do livro " + titulo + " aqui.",
    });
  }

  const r = await post("/chat", {
    pergunta: "quantos livros no total vc tem?",
    nivel: "so_pai",
  });
  const resp = r.corpo.resposta;
  console.log("\n" + resp + "\n");
  confere("total 7, aqui 4, Turquesa 3",
    r.corpo.total_conjunto === 7 &&
    r.corpo.total_armario_onix === 4 &&
    r.corpo.total_armario_casa === 3);
  confere("Tudo Sobre o Oficial fora da conta de livro",
    !resp.includes("Tudo Sobre o Oficial") &&
    r.corpo.inventario.livros.every(
      (l) => !l.nome.includes("Oficial")));
  confere("formato organizado com emoji e quebras",
    resp.startsWith("📚 7 livros no total, pai:\n\n") &&
    resp.includes("🏠 Aqui no meu armário são 4:\n1. ") &&
    resp.includes("\n\n💎 E na Turquesa são 3:\n5. ") &&
    resp.split("\n").filter((l) => /^\d+\. /.test(l))
      .length === 7);
  confere("um livro por linha, numeracao continua",
    resp.includes("\n4. ") && resp.includes("\n7. ") &&
    !resp.includes("\n8. "));
  confere("nome limpo, sem acento quebrado",
    resp.includes("O Pequeno Príncipe") &&
    resp.includes("Saint-Exupéry") &&
    resp.includes("Sonho de Uma Noite de Verão") &&
    !resp.includes("Pr Ncipe") &&
    !resp.includes("Exup Ry"));

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  casaFalsa.close();
  process.exit(passou === total ? 0 : 1);
}));
