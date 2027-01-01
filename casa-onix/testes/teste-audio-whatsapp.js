// Audio do dono no WhatsApp (2026-12-31): baixa, Gemini
// transcreve (falsa aqui), cerebro responde ao falado.
// Grupo/comum sem resposta. Numeros inventados.
const { WhatsAppDiamante } = require("../lib/whatsapp");
let passou = 0, total = 0;
const confere = (n, c) => { total++; c ? passou++ : 0;
  console.log(c ? "OK  " : "FALHOU", n); };
const DONO = "5571900000001", COMUM = "5571900000003";
async function cenario() {
  const enviados = [], pedidos = [];
  const w = new WhatsAppDiamante({}, async (texto) => {
    pedidos.push(texto);
    return { resposta: "Ouvi, pai: " + texto };
  }, { esperaMs: 0,
    baixarMidiaWhats: async () => Buffer.from("audio-falso"),
    transcreverAudio: async (dados, mime) =>
      dados.length && mime.startsWith("audio/")
        ? "manda a pagina cinco" : "",
    ouvirAudio: async () => ({ transcricao: "manda a pagina cinco",
      tom: "zoando, rindo", contexto: "pedido de livro" }) });
  w.configLocal = { numero_dono: DONO, numero_bot: "5571900000002" };
  w.sock = { sendMessage: async (para, corpo) => {
    enviados.push({ para, texto: corpo.text });
    return { key: { id: "env" + enviados.length } }; } };
  const msgAudio = (de, grupo, segundos) => ({
    key: { remoteJid: grupo ? "123@g.us" : de + "@s.whatsapp.net",
      participant: grupo ? de + "@s.whatsapp.net" : undefined,
      id: "m" + Math.random(), fromMe: false },
    messageTimestamp: Math.floor(Date.now() / 1000),
    message: { audioMessage: { mimetype: "audio/ogg; codecs=opus",
      seconds: segundos || 5, fileLength: 1000, ptt: true } } });
  await w.receber({ type: "notify", messages: [msgAudio(DONO)] });
  confere("audio do dono ouvido com tom e respondido",
    /manda a pagina cinco/.test(pedidos[0]) &&
    /zoando/.test(pedidos[0]) &&
    enviados.some((e) => /Ouvi, pai/.test(e.texto)));
  const citado = { key: { remoteJid: DONO + "@s.whatsapp.net",
      id: "mc1", fromMe: false },
    messageTimestamp: Math.floor(Date.now() / 1000),
    message: { extendedTextMessage: {
      text: "ta zoando ou falando serio?",
      contextInfo: { quotedMessage: { audioMessage: {
        mimetype: "audio/ogg", seconds: 5,
        fileLength: 1000, ptt: true } } } } } };
  await w.receber({ type: "notify", messages: [citado] });
  confere("audio citado + pergunta ouve, nao transcreve seco",
    pedidos.length === 2 && /zoando ou falando/.test(pedidos[1]) &&
    /Tom: zoando/.test(pedidos[1]));
  const pedidoTranscrever = { ...citado,
    key: { ...citado.key, id: "mc2" },
    message: { extendedTextMessage: {
      text: "!transcrever",
      contextInfo: citado.message.extendedTextMessage.contextInfo } } };
  await w.receber({ type: "notify",
    messages: [pedidoTranscrever] });
  confere("!transcrever intacto, so transcricao",
    pedidos.length === 2 &&
    enviados.some((e) => /🎙️ manda a pagina/.test(e.texto)));
  await w.receber({ type: "notify", messages: [msgAudio(COMUM)] });
  confere("audio de comum ouve e responde publico", pedidos.length === 3);
  await w.receber({ type: "notify",
    messages: [msgAudio(DONO, true)] });
  confere("audio em grupo sem resposta", pedidos.length === 3);
  await w.receber({ type: "notify",
    messages: [msgAudio(DONO, false, 999)] });
  confere("audio grande: aviso honesto, sem transcrever",
    pedidos.length === 3 &&
    enviados.some((e) => /grande demais/.test(e.texto)));
  console.log(passou + "/" + total);
  if (passou !== total) process.exit(1);
}
cenario();
