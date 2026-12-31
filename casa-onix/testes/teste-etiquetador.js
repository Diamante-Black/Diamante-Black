// Prova do etiquetador (ordem do pai, 2026-12-31):
// reacao 😂 fez o Diamante despejar a tabela de
// emojis inteira e batalhada sem ele pedir. Agora:
// reacao nao e pedido (curto, com alma, sem
// despejo); pedido de verdade sai montado bonito
// (numerado, um item por linha, respiro) e arquivo
// inteiro continua inteiro, sem corte.
delete process.env.MONGODB_URI;
delete process.env.GEMINI_API_KEY;
delete process.env.GEMINI_API_KEY_1;
delete process.env.GEMINI_API_KEY_2;
delete process.env.CASA_TURQUESA_URL;
delete process.env.DIAMANTE_BLACK_KEY;
const etiquetador = require("../lib/etiquetador");
const rag = require("../lib/rag");
const chat = require("../lib/chat");
const { Armario } = require("../lib/armario");
const { WhatsAppDiamante } = require("../lib/whatsapp");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}

// Tabela batalhada igual a do print (colunas).
const TABELA =
  "LISTA DE EMOJIS WHATSAPP\n" +
  "RISO        INOCENTE/SANTO    GRITO DE MEDO\n" +
  "RISO AMPLO  RINDO             APREENSIVO\n" +
  "TRISTE      BEIJO             CHORO\n" +
  "AMOR        CORACAO PARTIDO   DOIS CORACOES\n";
const montada = etiquetador.organizarTexto(TABELA);
confere("tabela vira lista numerada, um item por linha",
  /^1\. 🔹 LISTA DE EMOJIS WHATSAPP\n\n2\. 🔹 RISO\n\n/.test(montada) &&
  montada.includes("🔹 GRITO DE MEDO") &&
  montada.includes("🔹 DOIS CORACOES"));
confere("montada nao perde palavra nem batalha coluna",
  !/ {2,}/.test(montada.replace(/^.*letras.*$/m, "")) &&
  ["RISO AMPLO", "APREENSIVO", "CORACAO PARTIDO"]
    .every((w) => montada.includes(w)));

// Texto corrido: paragrafos ficam, sem numerar.
const corrido = etiquetador.organizarTexto(
  "Era uma vez um principe.\n\nEle morava num " +
  "planeta pequeno.\n\n\nE cuidava da rosa.");
confere("texto corrido mantem paragrafos",
  corrido.includes("Era uma vez") &&
  corrido.includes("\n\nEle morava") &&
  !/^1\./.test(corrido));

// Lista batalhada de resposta gerada sai montada.
const batalhada = etiquetador.organizarListaBatalhada(
  "Tem esses, pai: • Crime e Castigo • Dom Quixote " +
  "• Dracula • Odisseia");
confere("lista batalhada com bullet sai numerada",
  batalhada.includes("1. 🔹 Crime e Castigo") &&
  batalhada.includes("\n\n4. 🔹 Odisseia"));
confere("conversa comum nao mexe",
  etiquetador.organizarListaBatalhada(
    "Fala, pai, tamo junto 🖤") ===
    "Fala, pai, tamo junto 🖤");

// Reacao nao e pedido, mesmo com manda+codigo na ficha.
const PEDIDO_REACAO =
  "[reacao do pai no WhatsApp privado] O pai reagiu " +
  "com \"😂\" na minha mensagem (texto): \"sem " +
  "frescura de robo ou codigo? Manda a letra do " +
  "que voce quer resolver agora\". Responda curto.";
confere("reacao reconhecida", etiquetador.ehReacao(PEDIDO_REACAO));
confere("reacao nao e pedido de arquivo",
  rag.ehPedidoArquivo(PEDIDO_REACAO) === false);
confere("pedido de verdade continua pedido",
  rag.ehPedidoArquivo("manda o arquivo rag.js ai") === true);

(async () => {
  // Arquivo inteiro pedido: inteiro sem corte de
  // 3.000, montado numerado (tabela grande).
  const armario = new Armario();
  const linhas = [];
  for (let i = 1; i <= 120; i++)
    linhas.push("ITEM " + i + "        SIGNIFICADO " + i);
  const textoTabela = linhas.join("\n");
  const doc = armario.novoDocumentoArquivo({
    titulo: "lista de emojis", fonte: "emojis.txt",
    nivel: "so_pai", etiquetas: ["emoji", "tabela"],
    impressao_digital: "digital-emojis" });
  await armario.guardarPedacos(doc, [textoTabela]);
  await armario.registrarDocumento(doc);
  confere("tabela de teste passa de 3.000 letras",
    textoTabela.length > 3000);
  const entrega = await rag.entregarArquivo(
    armario, "manda o arquivo emojis.txt ai", "so_pai");
  confere("arquivo inteiro sem corte, ate o fim",
    entrega && entrega.resposta.includes("SIGNIFICADO 120") &&
    !entrega.resposta.includes("cortei"));
  confere("arquivo etiquetado e numerado",
    entrega.etiquetado === true &&
    entrega.resposta.includes("1. 🔹 ITEM 1") &&
    entrega.resposta.includes("🔹 SIGNIFICADO 120"));

  // Codigo inteiro: cru, pra copiar, com etiqueta.
  const docCodigo = armario.novoDocumentoArquivo({
    titulo: "codigo teste", fonte: "teste.js",
    nivel: "so_pai", etiquetas: ["codigo"],
    impressao_digital: "digital-codigo" });
  const codigo = "function oi() {\n  return 1;\n}\n" +
    "// fim do codigo\n";
  await armario.guardarPedacos(docCodigo, [codigo]);
  await armario.registrarDocumento(docCodigo);
  const entregaCodigo = await rag.entregarArquivo(
    armario, "manda o arquivo teste.js ai", "so_pai");
  confere("codigo inteiro cru com etiqueta",
    entregaCodigo.resposta.includes(codigo.trim()) &&
    entregaCodigo.resposta.startsWith("📄 teste.js"));

  // Reacao pelo chat/WhatsApp rapido: nao despeja a
  // tabela, resposta curta mesmo sem cerebro ligado.
  const rReacao = await chat.responderWhatsAppRapido(
    armario, PEDIDO_REACAO, "so_pai",
    { canal: "whatsapp", onde: "privado", quem: "dono" });
  confere("reacao no chat nao despeja arquivo",
    rReacao && rReacao.resposta.length <= 700 &&
    !rReacao.resposta.includes("SIGNIFICADO 120") &&
    rReacao.origem_resposta !== "arquivo_armario");

  // Reacao no WhatsApp com cerebro despejando:
  // etiquetador segura e responde curto com emoji.
  const DONO = "5571900000001";
  const whats = new WhatsAppDiamante(armario, async () => ({
    resposta: "📄 emojis.txt (2593 letras), pai:\n\n" +
      textoTabela,
    origem_resposta: "arquivo_armario" }));
  whats.esperaMs = 0;
  whats.configLocal = { numero_bot: "5571900000002",
    numero_dono: DONO };
  const enviadas = [];
  whats.sock = { sendMessage: async (para, msg) => {
    enviadas.push({ para, ...msg });
    return { key: { id: "e1" } };
  } };
  await whats.receber({ type: "notify", messages: [{
    key: { remoteJid: DONO + "@s.whatsapp.net", id: "r1" },
    message: { reactionMessage: { text: "😂",
      key: { remoteJid: DONO + "@s.whatsapp.net",
        fromMe: true, id: "alvo1" } } } }] });
  confere("reacao no WhatsApp: curto, sem despejo",
    enviadas.length === 1 &&
    (enviadas[0].text || "").length <= 700 &&
    (enviadas[0].text || "").includes("😂") &&
    !(enviadas[0].text || "").includes("SIGNIFICADO"));

  console.log(passou + "/" + total);
  process.exit(passou === total ? 0 : 1);
})();
