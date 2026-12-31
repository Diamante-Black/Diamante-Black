// Livro antigo sem pagina marcada (prova do pai,
// 2026-12-30 23:27): pagina 5 no WhatsApp caia na
// resposta programada "reenvia o PDF". Aqui o livro
// entra do JEITO ANTIGO (paginas juntadas com \n\n,
// pedacos de 2000 sem numero) a partir dos PDFs
// reais, e o pedido tem que entregar a pagina certa
// recuperada do guardado, sem reenvio e sem inventar.
const fs = require("fs");
const path = require("path");
const { Armario } = require("../lib/armario");
const bibliotecario = require("../lib/bibliotecario");
const chat = require("../lib/chat");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}
const arquivosPai = path.join(__dirname,
  "..", "..", "..", "user", "files");

async function textoAntigo(caminho) {
  const pdfjs = require("pdfjs-dist/legacy/build/pdf.js");
  pdfjs.GlobalWorkerOptions.workerSrc =
    require.resolve("pdfjs-dist/legacy/build/pdf.worker.js");
  const pasta = path.dirname(
    require.resolve("pdfjs-dist/package.json"));
  const pdf = await pdfjs.getDocument({
    data: new Uint8Array(fs.readFileSync(caminho)),
    disableFontFace: true,
    standardFontDataUrl: path.join(pasta, "standard_fonts") + "/",
    cMapUrl: path.join(pasta, "cmaps") + "/", cMapPacked: true,
  }).promise;
  const textos = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const pagina = await pdf.getPage(n);
    const conteudo = await pagina.getTextContent();
    textos.push(conteudo.items.map((i) => i.str).join(" ").trim());
    pagina.cleanup();
  }
  await pdf.destroy();
  // Jeito antigo: juntado sem numero de pagina.
  return textos.filter(Boolean).join("\n\n");
}

(async () => {
  delete process.env.CASA_TURQUESA_URL;
  delete process.env.DIAMANTE_BLACK_KEY;
  const armario = new Armario();
  const livros = [
    ["25.-O-Pequeno-Pr-ncipe-autor-Antoine-de-Saint-Exup-ry_134_ljfw.pdf",
      "O Pequeno Príncipe Antoine de Saint-Exupéry"],
    ["o-engenhoso-fidalgo-dom-quixote-de-la-mancha-miguel-de-cervantes_135_3e7r.pdf",
      "Dom Quixote Miguel de Cervantes"],
  ];
  for (const [nome, titulo] of livros) {
    const caminho = path.join(arquivosPai, nome);
    if (!fs.existsSync(caminho)) {
      console.log("FALHOU PDF real ausente:", nome);
      process.exit(1);
    }
    const r = await armario.alimentar({
      titulo, texto: await textoAntigo(caminho),
      fonte: nome, nivel: "so_pai", etiquetas: ["livro"],
    });
    confere(titulo + " entrou do jeito antigo, sem pagina",
      !r.erro && !r.duplicado);
  }
  const docs = await armario.documentosPorNivel("so_pai");
  confere("nenhum livro antigo tem pagina marcada",
    docs.every((d) => !d.paginas_marcadas));

  let r = await chat.responderChat(armario,
    "Manda a página 5 do Pequeno Príncipe aí", "so_pai");
  confere("pagina 5 Pequeno: trecho real das jiboias",
    /jib[óo]ia/i.test(r.resposta));
  confere("pagina 5 Pequeno: sem resposta programada",
    !/reenvia|antes da marca/i.test(r.resposta));
  confere("pagina 5 Pequeno: pagina 5 de 70",
    /página 5 de 70/.test(r.resposta));

  r = await chat.responderChat(armario,
    "Manda a página 5 do Dom Quixote aí", "so_pai");
  confere("pagina 5 Quixote: trecho real do Quijana",
    /Quijana/.test(r.resposta));
  confere("pagina 5 Quixote: sem resposta programada",
    !/reenvia|antes da marca/i.test(r.resposta));

  r = await bibliotecario.responderPagina(armario,
    "manda a página 250 do Pequeno Príncipe", "so_pai");
  confere("pagina 250 nao existe: honesto com total 70",
    /70 páginas/.test(r.resposta) &&
    !/reenvia/i.test(r.resposta));

  r = await bibliotecario.responderPagina(armario,
    "manda a página 50 toda do Pequeno Príncipe", "so_pai");
  confere("pagina 50 toda: texto real da pagina",
    r.resposta.length > 300 &&
    !/reenvia|antes da marca/i.test(r.resposta));

  // Tempo certo: bibliotecaria acha, RAG entrega, so
  // depois o Diamante responde (chat e WhatsApp).
  r = await chat.responderWhatsAppRapido(armario,
    "Manda a página 5 do Pequeno Príncipe aí", "so_pai",
    { canal: "whatsapp", onde: "privado" });
  confere("WhatsApp pagina 5: trecho real, sem programado",
    /jib[óo]ia/i.test(r.resposta) &&
    !/reenvia|antes da marca/i.test(r.resposta));
  confere("ordem do tempo registrada na fila certa",
    r.tempos && r.tempos.ordem ===
      "bibliotecaria>rag>diamante" &&
    r.tempos.cerebro_ms === 0);

  console.log(passou + "/" + total);
  process.exit(passou === total ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
