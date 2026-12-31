// Pagina inteira, sem limite (ordem do pai,
// 2026-12-30 23:39): pagina 5 do Pequeno Principe
// veio cortada em 900 letras (pagina tem 1.166).
// Agora: pediu pagina, entrega INTEIRA no chat e no
// WhatsApp; grande vai em partes numeradas, sem
// perder letra. Prova com o PDF real do pai.
const fs = require("fs");
const path = require("path");
const { Armario } = require("../lib/armario");
const chat = require("../lib/chat");
const { WhatsAppDiamante, partirTextoInteiro } =
  require("../lib/whatsapp");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}
const arquivosPai = path.join(__dirname,
  "..", "..", "..", "user", "files");
const normalizar = (t) =>
  String(t || "").replace(/\s+/g, " ").trim();

async function paginasDoPdf(caminho) {
  const pdfjs = require("pdfjs-dist/legacy/build/pdf.js");
  pdfjs.GlobalWorkerOptions.workerSrc =
    require.resolve("pdfjs-dist/legacy/build/pdf.worker.js");
  const pasta = path.dirname(
    require.resolve("pdfjs-dist/package.json"));
  const pdf = await pdfjs.getDocument({
    data: new Uint8Array(fs.readFileSync(caminho)),
    disableFontFace: true,
    standardFontDataUrl: path.join(pasta, "standard_fonts") + "/",
    cMapUrl: path.join(pasta, "cmaps") + "/",
    cMapPacked: true,
  }).promise;
  const textos = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const pagina = await pdf.getPage(n);
    const conteudo = await pagina.getTextContent();
    textos.push(conteudo.items.map((i) => i.str)
      .join(" ").trim());
    pagina.cleanup();
  }
  await pdf.destroy();
  return textos;
}

(async () => {
  delete process.env.CASA_TURQUESA_URL;
  delete process.env.DIAMANTE_BLACK_KEY;
  const caminho = path.join(arquivosPai,
    "25.-O-Pequeno-Pr-ncipe-autor-Antoine-de-Saint-Exup-ry_134_ljfw.pdf");
  if (!fs.existsSync(caminho)) {
    console.log("FALHOU PDF real ausente");
    process.exit(1);
  }
  const paginas = await paginasDoPdf(caminho);
  const pagina5 = normalizar(paginas[4]);
  confere("pagina 5 real passa das 900 letras do corte velho",
    pagina5.length > 900);
  console.log("pagina 5 real:", pagina5.length, "letras");

  const armario = new Armario();
  const r0 = await armario.alimentar({
    titulo: "O Pequeno Príncipe Antoine de Saint-Exupéry",
    texto: paginas.filter(Boolean).join("\n\n"),
    fonte: "pequeno.pdf", nivel: "so_pai",
    etiquetas: ["livro"],
  });
  confere("livro entrou do jeito antigo", !r0.erro);

  let r = await chat.responderChat(armario,
    "Manda a página 5 do Pequeno Príncipe aí", "so_pai");
  confere("chat: pagina 5 INTEIRA, ate a ultima letra",
    normalizar(r.resposta).endsWith(pagina5));
  confere("chat: sem corte de 900",
    r.resposta.length > 900 + 40);

  r = await chat.responderWhatsAppRapido(armario,
    "Manda a página 5 do Pequeno Príncipe aí", "so_pai",
    { canal: "whatsapp", onde: "privado" });
  confere("WhatsApp: pagina 5 INTEIRA, ate a ultima letra",
    normalizar(r.resposta).endsWith(pagina5));

  // Pagina grande: partes numeradas, sem perder letra.
  const grande = ("Era uma vez uma pagina bem grande. "
    .repeat(400)).trim();
  const partes = partirTextoInteiro(grande);
  confere("pagina grande vira varias partes",
    partes.length >= 3);
  confere("partes numeradas na ordem",
    partes.every((p, i) =>
      p.startsWith("(" + (i + 1) + "/" +
        partes.length + ")\n")));
  confere("juntando as partes volta o texto inteiro",
    normalizar(partes.map((p) =>
      p.replace(/^\(\d+\/\d+\)\n/, "")).join(" ")) ===
      normalizar(grande));
  confere("texto que cabe vai numa mensagem so",
    partirTextoInteiro("curto").length === 1);

  // Envio de verdade pelo caminho do WhatsApp.
  const whats = new WhatsAppDiamante(armario,
    async () => ({ resposta: grande }), {});
  whats.esperaMs = 0;
  const enviadas = [];
  whats.sock = { sendMessage: async (para, msg) => {
    enviadas.push(msg.text);
    return { key: { id: "m" + enviadas.length } };
  } };
  await whats.enviarResposta("dono", {}, grande);
  confere("WhatsApp manda as partes numeradas seguidas",
    enviadas.length === partes.length &&
    enviadas[0].startsWith("(1/") &&
    enviadas[enviadas.length - 1].startsWith(
      "(" + partes.length + "/"));

  console.log(passou + "/" + total);
  process.exit(passou === total ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
