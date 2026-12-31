// Prova promete-entrega (ordem do pai, 2026-12-31):
// pediu a tabela de emojis organizada e o Diamante
// prometeu "ja trago" / "mando ja" duas vezes, sem
// entregar nada. Agora: pedido de tabela/lista/
// arquivo busca, etiquetador monta bonito (um item
// por linha, emoji + significado) e entrega na
// MESMA resposta; promessa sem entrega nao chega
// no pai; nao achou, honesto na hora.
process.env.CASA_TURQUESA_URL = "https://casa-teste.exemplo";
process.env.DIAMANTE_BLACK_KEY = "chave-teste-casa";
process.env.CASA_CHAT_RETRY_MS = "5";
delete process.env.GEMINI_API_KEY;
delete process.env.GEMINI_API_KEY_1;
delete process.env.GEMINI_API_KEY_2;
delete process.env.MONGODB_URI;
let passou = 0, total = 0;
const confere = (n, c) => { total++; if (c) passou++;
  console.log(c ? "OK  " : "FALHOU", n); };
const etiquetador = require("../lib/etiquetador");
const rag = require("../lib/rag");
const chat = require("../lib/chat");
const { Armario } = require("../lib/armario");

// Frases reais dos prints do pai (13:34-13:36).
const PEDIDO =
  "Quero a tabela de organizado de emojis com os " +
  "significados assim exemplo: 💚 Coração verde " +
  "🥵 Calor suando";
const PROMESSA1 =
  "Manda ver, pai. Já tô puxando a lista de emojis " +
  "do armário e monto o esquema certinho do jeito " +
  "que você pediu, sem frescura. Deixa comigo que " +
  "já trago a tabela organizada para você conferir.";
const PROMESSA2 =
  "Pode deixar, pai. Tô com a lista inteira aqui " +
  "no esquema, organizada do jeito que você pediu, " +
  "sem frescura. Mando já para você conferir aí " +
  "no Poco C65. 🫡";

confere("pedido do print e pedido de tabela",
  etiquetador.ehPedidoTabelaLista(PEDIDO) &&
  rag.ehPedidoArquivo(PEDIDO));
confere("manda sua tabela tambem e pedido",
  rag.ehPedidoArquivo(
    "Manda sua tabela de emojis ai aqui no chat ele toda"));
confere("lista de livros nao e roubada",
  !rag.ehPedidoArquivo("manda a lista de livros ai"));
confere("conversa comum nao e pedido",
  !rag.ehPedidoArquivo("bom dia pai, tudo bem?"));
confere("promessa 1 do print reconhecida",
  etiquetador.ehPromessaSemEntrega(PROMESSA1));
confere("promessa 2 do print reconhecida",
  etiquetador.ehPromessaSemEntrega(PROMESSA2));
confere("entrega de verdade nao e promessa vazia",
  !etiquetador.ehPromessaSemEntrega(
    "Tá na mão, pai:\n\n1. 💚 Coração verde\n\n" +
    "2. 🥵 Calor suando\n\n3. ❤️ Amor"));
confere("conversa com alma nao e promessa",
  !etiquetador.ehPromessaSemEntrega(
    "Tamo junto, pai. Manda a braba ai que o " +
    "sistema ja ta no ponto. 🖤"));

(async () => {
  // Armario com a tabela e o guia de emojis, igual
  // ao de verdade (dois parentes do mesmo assunto).
  const armario = new Armario();
  const docLista = armario.novoDocumentoArquivo({
    titulo: "Emojis para whatsapp e pra tudo",
    fonte: "356143875-Lista-de-Emojis-Whatsapp.txt",
    nivel: "so_pai", etiquetas: ["emoji", "whatsapp"],
    impressao_digital: "digital-lista-emojis" });
  await armario.guardarPedacos(docLista, [
    "LISTA DE EMOJIS WHATSAPP\n" +
    "RISO        INOCENTE/SANTO\n" +
    "TRISTE      CHORO\n"]);
  await armario.registrarDocumento(docLista);
  const docGuia = armario.novoDocumentoArquivo({
    titulo: "Guia de Emojis e Significados",
    fonte: "Guia_de_Emojis_e_Significados.pdf",
    nivel: "so_pai", etiquetas: ["emoji", "guia"],
    impressao_digital: "digital-guia-emojis" });
  await armario.guardarPedacos(docGuia, [
    "💚        Coração verde\n" +
    "🥵        Calor suando\n" +
    "❤️        Amor\n" +
    "😂        Rindo muito\n"]);
  await armario.registrarDocumento(docGuia);

  // Pedido do print: entrega junto, montada, sem
  // promessa e sem devolver pergunta.
  const entrega = await rag.entregarArquivo(
    armario, PEDIDO, "so_pai");
  confere("pedido entrega na mesma resposta",
    entrega && entrega.origem_resposta ===
      "arquivo_armario" &&
    !etiquetador.ehPromessaSemEntrega(entrega.resposta));
  confere("montada emoji + significado, um por linha",
    entrega.resposta.includes("1. 💚 Coração verde") &&
    entrega.resposta.includes("2. 🥵 Calor suando") &&
    entrega.resposta.includes("😂 Rindo muito"));

  // Pelo WhatsApp rapido: nem passa pelo cerebro.
  const rWhats = await chat.responderWhatsAppRapido(
    armario, PEDIDO, "so_pai",
    { canal: "whatsapp", onde: "privado", quem: "dono" });
  confere("whatsapp: tabela entregue, sem promessa",
    rWhats.resposta.includes("💚 Coração verde") &&
    !/já trago|mando já|já tô puxando/i
      .test(rWhats.resposta));

  // Nao achou: honesto na hora, sem prometer.
  const rNada = await rag.entregarArquivo(
    armario, "manda a tabela de precos da obra ai",
    "so_pai");
  confere("nao achou: honesto na hora",
    rNada.origem_resposta === "tabela_nao_achei" &&
    /não achei/.test(rNada.resposta) &&
    !etiquetador.ehPromessaSemEntrega(rNada.resposta));

  // Cerebro prometendo de novo (print): a promessa
  // nao chega; ou entrega junto, ou honesto.
  const respostaCasa = (objeto) => ({ ok: true,
    status: 200, json: async () => objeto,
    text: async () => JSON.stringify(objeto) });
  global.fetch = async () =>
    respostaCasa({ resposta: PROMESSA1 });
  const rPromessa = await chat.responderWhatsAppRapido(
    armario, "espero ok 🫡", "so_pai",
    { canal: "whatsapp", onde: "privado", quem: "dono" });
  confere("promessa do cerebro nao chega no pai",
    !/já trago|já tô puxando/i.test(rPromessa.resposta) &&
    /não trouxe|Coração verde/.test(rPromessa.resposta));

  // Reacao continua nao sendo pedido nem despejo.
  const rReacao = await chat.responderWhatsAppRapido(
    armario,
    "[reacao do pai no WhatsApp privado] O pai " +
    "reagiu com \"😂\" na minha mensagem (texto): " +
    "\"manda a tabela\". Responda curto.",
    "so_pai",
    { canal: "whatsapp", onde: "privado", quem: "dono" });
  confere("reacao nao despeja tabela",
    !rReacao.resposta.includes("Coração verde") &&
    rReacao.resposta.length <= 700);

  console.log(passou + "/" + total);
  process.exit(passou === total ? 0 : 1);
})();
