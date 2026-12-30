// Prova legenda com alma (2026-12-30, ordem do pai):
// nada de "achei no armario" nem frase programada; a
// legenda vem do cerebro da Casa, variando no jeito
// dele. Cerebro falso aqui; sem cerebro, fallback curto
// e a midia vai mesmo assim.
process.env.CASA_TURQUESA_URL = "http://casa-falsa.local";
process.env.DIAMANTE_BLACK_KEY = "chave-de-teste-legenda";
process.env.LEGENDA_CEREBRO_MS = "300";
const { responderChat, responderWhatsAppRapido } =
  require("../lib/chat");
const { WhatsAppDiamante } = require("../lib/whatsapp");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

let modoCerebro = "alma";
let corpoCasa = null;
global.fetch = async (url, opcoes) => {
  corpoCasa = JSON.parse(opcoes.body);
  if (modoCerebro === "lento") await espera(2000);
  if (modoCerebro === "falha")
    return { ok: false, status: 503,
      text: async () => "<html>acordando</html>" };
  const legenda = modoCerebro === "armario"
    ? "Achei no armário pra você, pai"
    : "Esse vídeo sou eu o gostosão, brilhando muito 🔥";
  return { ok: true, status: 200,
    text: async () => JSON.stringify(
      { ok: true, resposta: legenda }) };
};

const armarioFalso = {
  async buscarVideo() {
    return { id: "vid1",
      titulo: "Diamante Black eu sou esse..",
      etiquetas: ["diamante", "rei"] };
  },
  async buscarImagem() {
    return { id: "img1",
      titulo: "Pai Criador Meste do Diamante Black Ande",
      etiquetas: ["pai"] };
  },
  async obterVideo() {
    return { ficha: {}, dados: Buffer.from("video-falso") };
  },
  async obterImagem() {
    return { ficha: {}, dados: Buffer.from("foto-falsa") };
  },
  async registrarTrocaChat() {
    return { guardada: true, total: 20 };
  },
  async historicoChat() { return []; },
  async buscarInteiro() { return { achados: [] }; },
};

(async () => {
  // Video dele: legenda vem do cerebro, sem armario.
  modoCerebro = "alma";
  const video = await responderWhatsAppRapido(
    armarioFalso, "Manda um vídeo de vc ?", "so_pai",
    { canal: "whatsapp", onde: "privado" });
  confere("legenda do video vem do cerebro/alma",
    video.resposta ===
      "Esse vídeo sou eu o gostosão, brilhando muito 🔥" &&
    video.legenda_alma === true &&
    video.video && video.video.id === "vid1");
  confere("pedido de legenda sem armario no texto final",
    !/arm[aá]rio/i.test(video.resposta));
  confere("contexto curto pro cerebro: pai, pedido, tipo",
    /quem pediu é o pai/.test(corpoCasa.mensagem) &&
    /Manda um vídeo de vc/.test(corpoCasa.mensagem) &&
    /vídeo/.test(corpoCasa.mensagem) &&
    /NUNCA fale de armário/.test(corpoCasa.mensagem));

  // Foto do pai no chat: mesma alma, sem titulo cortado.
  const foto = await responderChat(
    armarioFalso, "manda a foto do pai", "so_pai");
  confere("foto no chat sem armario nem titulo cortado",
    foto.imagem && foto.imagem.id === "img1" &&
    !/arm[aá]rio|Ande|Meste/i.test(foto.resposta));

  // Cerebro falando de armario: rejeita, fallback curto.
  modoCerebro = "armario";
  const rejeitada = await responderWhatsAppRapido(
    armarioFalso, "manda o video seu", "so_pai",
    { canal: "whatsapp", onde: "privado" });
  confere("legenda com armario e rejeitada pro fallback",
    rejeitada.resposta === "Sou eu, pai 💎" &&
    rejeitada.video.id === "vid1");

  // Cerebro falhou: fallback honesto, midia vai.
  modoCerebro = "falha";
  const semCerebro = await responderWhatsAppRapido(
    armarioFalso, "manda o video seu", "so_pai",
    { canal: "whatsapp", onde: "privado" });
  confere("sem cerebro: fallback curto e video anexado",
    semCerebro.resposta === "Sou eu, pai 💎" &&
    semCerebro.video.id === "vid1");

  // Cerebro lento: teto curto, midia nao trava.
  modoCerebro = "lento";
  const inicio = Date.now();
  const lento = await responderWhatsAppRapido(
    armarioFalso, "manda o video seu", "so_pai",
    { canal: "whatsapp", onde: "privado" });
  confere("cerebro lento nao segura a midia",
    Date.now() - inicio < 1500 &&
    lento.resposta === "Sou eu, pai 💎");

  // WhatsApp de verdade (motor falso): video anexado com
  // legenda da alma.
  modoCerebro = "alma";
  const whats = new WhatsAppDiamante(armarioFalso,
    (texto, nivel) => responderWhatsAppRapido(
      armarioFalso, texto, nivel,
      { canal: "whatsapp", onde: "privado" }), {});
  whats.esperaMs = 0;
  whats.configLocal = { numero_bot: "5571900000002",
    numero_dono: "5571900000001" };
  const enviadas = [];
  whats.sock = { sendMessage: async (para, msg) => {
    enviadas.push({ para, ...msg });
  } };
  await whats.receber({ type: "notify", messages: [{
    key: { remoteJid: "5571900000001@s.whatsapp.net",
      id: "legenda1" },
    message: { conversation: "Manda um vídeo de vc ?" },
  }] });
  confere("whatsapp manda video com legenda da alma",
    enviadas.length === 1 &&
    enviadas[0].video.toString() === "video-falso" &&
    /gostosão/.test(enviadas[0].caption) &&
    !/arm[aá]rio/i.test(enviadas[0].caption));

  console.log("\n" + passou + "/" + total);
  process.exit(passou === total ? 0 : 1);
})();
