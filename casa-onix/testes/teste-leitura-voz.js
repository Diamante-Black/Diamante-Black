// Prova leitura em voz (ordem do pai, 2026-12-31):
// "leia ai pra mim" citando mensagem le o texto citado
// do jeito que ta, em audio, sem resumir nem passar
// pelo cerebro; grande em audios seguidos sem perder
// letra; leitura entra no historico (20, renova).
const { WhatsAppDiamante } = require("../lib/whatsapp");
const { Armario } = require("../lib/armario");
const { ehPedidoLeitura, partirLeitura, textoPraLer } =
  require("../lib/voz");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}
const DONO = "5571900000001";
const BOT = "5571900000002";

// Pagina citada de verdade, maior que o corte velho de
// 500 do contexto: leitura nao pode perder o final.
const PAGINA = "📚 O Pequeno Príncipe Autor Antoine de " +
  "Saint-Exupéry — página 50 de 70, pai:\n\n" +
  "O principezinho contemplou-as. Eram todas iguais a " +
  "sua flor. - Quem sois? perguntou ele estupefato. " +
  "- Somos rosas, disseram as rosas. - Ah! exclamou o " +
  "principezinho. E ele sentiu-se extremamente infeliz. " +
  "Sua flor lhe havia contado que ela era a única de " +
  "sua espécie em todo o universo. E eis que havia " +
  "cinco mil, igualzinhas, num só jardim! Ela haveria " +
  "de ficar bem vermelha, pensou ele, se visse isto. " +
  "Começaria a tossir, fingiria morrer, para escapar " +
  "ao ridículo. E eu então teria que fingir que " +
  "cuidava dela; porque se não, só para me humilhar, " +
  "ela era bem capaz de morrer de verdade. Depois, " +
  "refletiu ainda: eu me julgava rico de uma flor sem " +
  "igual, e é apenas uma rosa comum que eu possuo. " +
  "Uma rosa e três vulcões que me dão pelo joelho, um " +
  "dos quais extinto para sempre. Isso não faz de mim " +
  "um príncipe muito grande. E, deitado na relva, " +
  "ele chorou.";

async function cenario(opcoes = {}) {
  const armario = opcoes.armario || new Armario();
  let cerebroChamado = 0;
  const whats = new WhatsAppDiamante(armario,
    async () => { cerebroChamado++;
      return { resposta: "resposta do cerebro",
        tempos: { busca_ms: 0, cerebro_ms: 1,
          caminho: "completo" } }; },
    { gerarVoz: opcoes.gerarVoz });
  whats.esperaMs = 0;
  whats.configLocal = { numero_bot: BOT, numero_dono: DONO };
  const enviadas = [];
  whats.sock = { sendMessage: async (para, msg) => {
    enviadas.push({ para, ...msg });
    return { key: { id: "e" + enviadas.length } };
  } };
  return { whats, enviadas, armario,
    cerebro: () => cerebroChamado };
}
const msgCitada = (de, texto, citado) => ({
  type: "notify",
  messages: [{ key: { remoteJid: de,
      id: "m" + Math.random() },
    message: { extendedTextMessage: { text: texto,
      contextInfo: { quotedMessage:
        { conversation: citado } } } } }],
});
const msgTexto = (de, texto) => ({
  type: "notify",
  messages: [{ key: { remoteJid: de,
      id: "m" + Math.random() },
    message: { conversation: texto } }],
});

(async () => {
  confere("pedido do jeito dele: leia ai pra mim",
    ehPedidoLeitura("Leia aí pra mim") === true);
  confere("pedido: le isso / ler essa mensagem",
    ehPedidoLeitura("lê isso aí") === true &&
    ehPedidoLeitura("ler essa mensagem pra mim") === true);
  confere("sem pedido: pagina e imagem nao sao leitura",
    ehPedidoLeitura("manda a pagina 50") === false &&
    ehPedidoLeitura("gera uma imagem de diamante") === false);

  const pedacos = partirLeitura(PAGINA);
  confere("pagina grande parte em audios de ate 700",
    pedacos.length >= 2 &&
    pedacos.every((p) => p.length <= 700));
  confere("sem perder letra: palavras iguais e na ordem",
    pedacos.join(" ") === textoPraLer(PAGINA));
  confere("final da pagina nao se perde",
    pedacos[pedacos.length - 1].endsWith("ele chorou."));

  // Leitura citada: audio(s) com o texto inteiro, sem
  // cerebro, sem texto resumido junto.
  {
    const lidos = [];
    const { whats, enviadas, cerebro } = await cenario({
      gerarVoz: async (texto, opcoes) => {
        lidos.push({ texto, leitura: !!(opcoes &&
          opcoes.leitura) });
        return { dados: Buffer.from("OggS-leitura"),
          mimetype: "audio/ogg; codecs=opus" };
      } });
    await whats.receber(msgCitada(
      DONO + "@s.whatsapp.net", "Leia aí pra mim", PAGINA));
    confere("leu em audio(s), sem passar pelo cerebro",
      enviadas.length === pedacos.length &&
      enviadas.every((e) => e.ptt === true && e.audio) &&
      cerebro() === 0);
    confere("leu do jeito que ta, inteiro e na ordem",
      lidos.every((l) => l.leitura) &&
      lidos.map((l) => l.texto).join(" ") ===
        textoPraLer(PAGINA));
  }

  // Historico: entra como troca; encheu 20, renova.
  {
    const armario = new Armario();
    for (let i = 1; i <= 20; i++)
      await armario.registrarTrocaChat({
        pergunta: "pergunta " + i, resposta: "resposta " + i,
        nivel: "so_pai", origem: "whatsapp" });
    const { whats } = await cenario({ armario,
      gerarVoz: async () => ({
        dados: Buffer.from("OggS"), mimetype:
          "audio/ogg; codecs=opus" }) });
    await whats.receber(msgCitada(
      DONO + "@s.whatsapp.net", "Leia aí pra mim",
      "Texto curto pra ler, pai."));
    const historico = await armario.historicoChat("so_pai");
    confere("leitura no historico, 20 e renovando",
      historico.length === 20 &&
      historico[0].pergunta === "pergunta 2" &&
      historico[19].origem === "whatsapp-leitura" &&
      /leitura em voz/.test(historico[19].resposta));
  }

  // Sem citado: honesto, pede pra marcar, sem audio.
  {
    const { whats, enviadas, cerebro } = await cenario({
      gerarVoz: async () => ({ dados: Buffer.from("OggS") }) });
    await whats.receber(msgTexto(
      DONO + "@s.whatsapp.net", "leia aí pra mim"));
    confere("sem citado: pede pra marcar, sem fingir",
      enviadas.some((e) => /marca\/cita/.test(e.text || "")) &&
      !enviadas.some((e) => e.ptt) && cerebro() === 0);
  }

  // Voz falhou: honesto, nunca diz que leu.
  {
    const { whats, enviadas } = await cenario({
      gerarVoz: async () => null });
    await whats.receber(msgCitada(
      DONO + "@s.whatsapp.net", "leia aí pra mim",
      "Texto curto."));
    confere("voz falhou: aviso honesto, sem audio",
      enviadas.some((e) =>
        /não consegui/.test(e.text || "")) &&
      !enviadas.some((e) => e.ptt));
  }

  // Citado sem pedido de leitura: contexto de sempre,
  // cerebro responde (nao quebrou o citado comum).
  {
    const { whats, enviadas, cerebro } = await cenario({
      gerarVoz: async () => ({ dados: Buffer.from("OggS") }) });
    await whats.receber(msgCitada(
      DONO + "@s.whatsapp.net", "o que isso quer dizer?",
      "Um trecho qualquer."));
    confere("citado comum segue pro cerebro, sem audio",
      cerebro() === 1 &&
      enviadas.some((e) => e.text) &&
      !enviadas.some((e) => e.ptt));
  }

  // Comum e grupo pedindo leitura: sem resposta.
  {
    const { whats, enviadas } = await cenario({
      gerarVoz: async () => ({ dados: Buffer.from("OggS") }) });
    await whats.receber(msgCitada(
      "5571900000099@s.whatsapp.net", "leia aí pra mim",
      "Texto do comum."));
    await whats.receber(msgCitada(
      "123456789@g.us", "leia aí pra mim", "Texto do grupo."));
    confere("comum le citado dele, grupo nao",
      enviadas.length === 1 &&
      enviadas.some((e) => e.ptt));
  }

  console.log(passou + "/" + total);
  if (passou !== total) process.exit(1);
})();
