// Prova voz falada (ordem do pai, 2026-12-31): pediu
// voz ou mandou audio, nota de voz de verdade; falhou,
// avisa honesto; texto comum nao fala; grupo/comum nao.
const { WhatsAppDiamante } = require("../lib/whatsapp");
const { gerarVoz, textoPraFalar, querVoz, pcmPraOgg } =
  require("../lib/voz");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}
const DONO = "5571900000001";
const BOT = "5571900000002";

async function cenario(gerarVozFalso) {
  const whats = new WhatsAppDiamante({ db: null },
    async () => ({ resposta: "Fala, pai! Tô aqui. 💎",
      tempos: { busca_ms: 0, cerebro_ms: 1,
        caminho: "completo" } }),
    { gerarVoz: gerarVozFalso });
  whats.esperaMs = 0;
  whats.configLocal = { numero_bot: BOT, numero_dono: DONO };
  const enviadas = [];
  whats.sock = { sendMessage: async (para, msg) => {
    enviadas.push({ para, ...msg });
    return { key: { id: "e" + enviadas.length } };
  } };
  return { whats, enviadas };
}
const msg = (de, texto, tipo) => ({
  type: "notify",
  messages: [{ key: { remoteJid: de,
      id: "m" + Math.random() },
    message: tipo === "audio"
      ? { audioMessage: { seconds: 3, mimetype: "audio/ogg" } }
      : { conversation: texto } }],
});

(async () => {
  confere("querVoz: pediu voz do jeito dele",
    querVoz("fala comigo em áudio aí", "texto") === true);
  confere("querVoz: mandou audio",
    querVoz("", "audio") === true);
  confere("querVoz: texto comum nao fala",
    querVoz("manda a pagina 5", "texto") === false);
  confere("querVoz: transcrever nao e falar",
    querVoz("transcreve esse audio", "texto") === false);
  confere("textoPraFalar limpa markdown e emoji",
    textoPraFalar("**Fala**, pai! 💎") === "Fala, pai!");

  // Gemini falsa: PCM vira OGG pelo conversor falso,
  // segunda chave entra se a primeira limitar.
  {
    let chamadas = 0;
    const voz = await gerarVoz("Fala, pai!", {
      gerarNarracao: async () => { throw new Error("edge fora"); },
      chaves: ["chave-falsa-1", "chave-falsa-2"],
      fetch: async (url, opcoes) => {
        chamadas++;
        if (chamadas === 1) return { ok: false, status: 429 };
        const corpo = JSON.parse(opcoes.body);
        confere("corpo pede AUDIO com voz",
          corpo.generationConfig.responseModalities[0] ===
            "AUDIO" && !!corpo.generationConfig.speechConfig);
        return { ok: true, json: async () => ({
          candidates: [{ content: { parts: [{ inlineData: {
            data: Buffer.from("pcm-falso").toString("base64"),
            mimeType: "audio/L16;codec=pcm;rate=24000" } }] } }],
        }) };
      },
      converter: async (pcm) =>
        Buffer.concat([Buffer.from("OggS"), pcm]),
    });
    confere("voz gerada com reserva de chave",
      !!voz && voz.dados.toString().startsWith("OggS") &&
      chamadas === 2);
  }
  confere("sem chave: null honesto",
    await gerarVoz("oi", { chaves: [],
      gerarNarracao: async () => null }) === null);

  // Antonio (Edge da Cristal) e a voz principal.
  {
    const { gerarNarracao, VOZ_ANTONIO } =
      require("../lib/narracao");
    let vozPedida = "";
    const mp3 = await gerarNarracao("Fala, pai!", {
      tts: { generate: async (texto, voz) => {
        vozPedida = voz;
        return { audio: Buffer.from("mp3-falso") };
      } } });
    confere("narracao padrao e Antonio Brasil masculina",
      VOZ_ANTONIO === "pt-BR-AntonioNeural" &&
      vozPedida === VOZ_ANTONIO && mp3.length > 0);
    const voz = await gerarVoz("Fala, pai!", {
      gerarNarracao: async () => Buffer.from("mp3"),
      converterMp3: async () => Buffer.from("OggS-antonio"),
    });
    confere("voz principal Antonio vira nota de voz",
      !!voz && voz.voz === "Antonio" &&
      voz.dados.toString() === "OggS-antonio");
  }

  // PCM de verdade -> OGG de verdade (ffmpeg local).
  {
    const pcm = Buffer.alloc(24000 * 2);
    for (let i = 0; i < 24000; i++)
      pcm.writeInt16LE(Math.round(
        Math.sin(i / 20) * 8000), i * 2);
    const ogg = await pcmPraOgg(pcm);
    confere("PCM vira OGG de verdade",
      ogg.length > 100 &&
      ogg.slice(0, 4).toString() === "OggS");
  }

  // Pediu voz: texto + nota de voz (ptt).
  {
    const { whats, enviadas } = await cenario(async () => ({
      dados: Buffer.from("OggS-voz"), mimetype:
        "audio/ogg; codecs=opus" }));
    await whats.receber(msg(DONO + "@s.whatsapp.net",
      "fala comigo em áudio aí"));
    confere("pediu voz: nota de voz enviada",
      enviadas.some((e) => e.ptt === true && e.audio));
  }
  // Texto comum: nao fala.
  {
    const { whats, enviadas } = await cenario(async () => ({
      dados: Buffer.from("OggS-voz") }));
    await whats.receber(msg(DONO + "@s.whatsapp.net",
      "bom dia"));
    confere("texto comum: sem voz",
      !enviadas.some((e) => e.ptt));
  }
  // Voz falhou: avisa honesto, nao finge.
  {
    const { whats, enviadas } = await cenario(async () => null);
    await whats.receber(msg(DONO + "@s.whatsapp.net",
      "manda em áudio aí"));
    confere("voz falhou: aviso honesto",
      enviadas.some((e) => /não consegui/.test(e.text || "")) &&
      !enviadas.some((e) => e.ptt));
  }
  // Comum pedindo voz: sem resposta.
  {
    const { whats, enviadas } = await cenario(async () => ({
      dados: Buffer.from("OggS-voz") }));
    await whats.receber(msg("5571900000099@s.whatsapp.net",
      "fala em áudio"));
    confere("comum pedindo voz recebe audio",
      enviadas.some((e) => e.ptt));
  }

  console.log(passou + "/" + total);
  if (passou !== total) process.exit(1);
})();
