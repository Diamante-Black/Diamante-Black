// Conserto 2026-12-31, provas do pai:
// 1) audio travou ouvindo 2x seguidas depois de funcionar
//    (limite passageiro nas duas Gemini = desistencia);
// 2) "Manda um audio dando, bom dia pai" mandou foto.
// Numeros/chaves inventados, sem rede de verdade.
process.env.GEMINI_API_KEY_1 = "chave-teste-um";
process.env.GEMINI_API_KEY_2 = "chave-teste-dois";
process.env.GEMINI_RETRY_MS = "5";
let passou = 0, total = 0;
const confere = (n, c) => { total++; c ? passou++ : 0;
  console.log(c ? "OK  " : "FALHOU", n); };

async function parteGemini() {
  const rag = require("../lib/rag");
  let chamadas = 0;
  const fetchReal = global.fetch;
  global.fetch = async () => {
    chamadas++;
    if (chamadas <= 2)
      return { ok: false, status: 429,
        json: async () => ({}) };
    return { ok: true, status: 200, json: async () => ({
      candidates: [{ content: { parts: [{ text:
        "FALADO: bom dia pai\nTOM: zoando" }] } }] }) };
  };
  try {
    const ouvido = await rag.ouvirAudio(
      Buffer.from("audio-falso"), "audio/ogg", "");
    confere("429 nas duas chaves: repete e ouve",
      chamadas === 3 && ouvido &&
      ouvido.transcricao === "bom dia pai" &&
      ouvido.tom === "zoando");
    chamadas = 0;
    global.fetch = async () => {
      chamadas++;
      return { ok: false, status: 429,
        json: async () => ({}) };
    };
    let erro = null;
    try {
      await rag.ouvirAudio(Buffer.from("x"), "audio/ogg", "");
    } catch (e) { erro = e; }
    confere("429 sempre: erro honesto 429, sem inventar ouvido",
      chamadas === 4 && erro && erro.status === 429);
  } finally { global.fetch = fetchReal; }
}

async function parteWhats() {
  const { WhatsAppDiamante } = require("../lib/whatsapp");
  const DONO = "5571900000001";
  const enviados = [], pedidos = [];
  let baixadas = 0;
  const w = new WhatsAppDiamante({}, async (texto) => {
    pedidos.push(texto);
    return { resposta: "Ouvi, pai" };
  }, { esperaMs: 0,
    baixarMidiaWhats: async () => {
      baixadas++;
      if (baixadas === 1) throw new Error("rede caiu");
      return Buffer.from("audio-falso");
    },
    ouvirAudio: async () => ({ transcricao: "bom dia",
      tom: "na paz", contexto: "" }) });
  w.configLocal = { numero_dono: DONO,
    numero_bot: "5571900000002" };
  w.sock = { sendMessage: async (para, corpo) => {
    enviados.push(corpo.text || "");
    return { key: { id: "env" + enviados.length } }; } };
  const msgAudio = (id) => ({
    key: { remoteJid: DONO + "@s.whatsapp.net",
      id, fromMe: false },
    messageTimestamp: Math.floor(Date.now() / 1000),
    message: { audioMessage: {
      mimetype: "audio/ogg; codecs=opus",
      seconds: 5, fileLength: 1000, ptt: true } } });
  await w.receber({ type: "notify",
    messages: [msgAudio("a1")] });
  confere("baixar falha 1x, repete e ouve",
    baixadas === 2 && pedidos.length === 1 &&
    enviados.some((t) => /Ouvi, pai/.test(t)));
  // Limite 429 no ouvido: aviso honesto, cerebro nao chama.
  const w2 = new WhatsAppDiamante({}, async (texto) => {
    pedidos.push(texto);
    return { resposta: "nao era pra chamar" };
  }, { esperaMs: 0,
    baixarMidiaWhats: async () => Buffer.from("audio"),
    ouvirAudio: async () => {
      const e = new Error("Gemini respondeu 429");
      e.status = 429; throw e;
    } });
  w2.configLocal = w.configLocal;
  w2.sock = w.sock;
  await w2.receber({ type: "notify",
    messages: [msgAudio("a2")] });
  confere("limite 429: avisa espera 1 minuto, sem inventar",
    pedidos.length === 1 &&
    enviados.some((t) => /limite/.test(t) &&
      /1 minuto/.test(t) && /sem inventar/.test(t)) &&
    w2.logs.some((l) => /429/.test(l)));
}

async function parteFoto() {
  delete process.env.CASA_TURQUESA_URL;
  delete process.env.DIAMANTE_BLACK_KEY;
  const { responderChat } = require("../lib/chat");
  const armario = {
    buscarImagem: async () => ({ id: "img1",
      titulo: "Pai criador mestre Anderson",
      etiquetas: ["pai"] }),
    registrarTrocaChat: async () => ({ guardada: true, total: 1 }),
    documentosPorNivel: async () => [],
    buscarInteiro: async () => ({ achados: [] }),
    buscarVideo: async () => null,
    historicoChat: async () => [],
  };
  for (const frase of [
      "Manda um áudio dando, bom dia pai",
      "manda um audio dando bom dia pai",
      "fala bom dia pro pai em audio",
      "manda bom dia pro pai"]) {
    const r = await responderChat(armario, frase, "so_pai");
    confere("sem foto: " + frase, !r.imagem && !r.video,
      );
  }
  for (const frase of ["cadê teu pai criador manda aí",
      "manda aí a do criador", "mostra teu pai",
      "quero ver o pai criador", "manda a foto do pai"]) {
    const r = await responderChat(armario, frase, "so_pai");
    confere("foto pedida continua: " + frase,
      r.imagem && r.imagem.id === "img1");
  }
}

(async () => {
  await parteGemini();
  await parteWhats();
  await parteFoto();
  console.log(passou + "/" + total);
  if (passou !== total) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
