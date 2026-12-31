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
        ? "manda a pagina cinco" : "" });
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
  confere("audio do dono transcrito e respondido",
    pedidos[0] === "manda a pagina cinco" &&
    enviados.some((e) => /Ouvi, pai/.test(e.texto)));
  await w.receber({ type: "notify", messages: [msgAudio(COMUM)] });
  confere("audio de comum sem resposta", pedidos.length === 1);
  await w.receber({ type: "notify",
    messages: [msgAudio(DONO, true)] });
  confere("audio em grupo sem resposta", pedidos.length === 1);
  await w.receber({ type: "notify",
    messages: [msgAudio(DONO, false, 999)] });
  confere("audio grande: aviso honesto, sem transcrever",
    pedidos.length === 1 &&
    enviados.some((e) => /grande demais/.test(e.texto)));
  console.log(passou + "/" + total);
  if (passou !== total) process.exit(1);
}
cenario();
