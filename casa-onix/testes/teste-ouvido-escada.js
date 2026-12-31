// Conserto ouvido 2026-12-31 (print do pai: log
// "gemini demorou demais"): segunda chave entra em
// paralelo se a primeira demorar, sem esperar estourar;
// teto generoso, fila nao presa pra sempre.
// Chaves inventadas, sem rede de verdade.
process.env.GEMINI_API_KEY_1 = "chave-teste-um";
process.env.GEMINI_API_KEY_2 = "chave-teste-dois";
process.env.GEMINI_RETRY_MS = "5";
process.env.GEMINI_OUVIDO_SEGUNDA_MS = "30";
process.env.GEMINI_OUVIDO_TETO_MS = "400";
process.env.GEMINI_OUVIDO_TOTAL_MS = "600";
let passou = 0, total = 0;
const confere = (n, c) => { total++; if (c) passou++;
  console.log(c ? "OK  " : "FALHOU", n); };
const rag = require("../lib/rag");
const fetchReal = global.fetch;
const resposta = (texto) => ({ ok: true, status: 200,
  json: async () => ({ candidates: [{ content:
    { parts: [{ text: texto }] } }] }) });
// Fetch que so responde quando o relogio aborta.
const pendurado = (opcoes) => new Promise((_, reject) => {
  opcoes.signal.addEventListener("abort", () => {
    const e = new Error("abortado");
    e.name = "AbortError";
    reject(e);
  });
});

(async () => {
  try {
    // 1) Primeira pendura, segunda entra aos 30ms e ganha
    //    bem antes do teto de 400ms da primeira.
    {
      let chamadas = 0;
      const t0 = Date.now();
      global.fetch = async (url, opcoes) => {
        chamadas++;
        if (chamadas === 1) return pendurado(opcoes);
        return resposta("FALADO: bom dia pai\nTOM: na paz");
      };
      const ouvido = await rag.ouvirAudio(
        Buffer.from("audio-curto"), "audio/ogg", "");
      const gasto = Date.now() - t0;
      confere("primeira lenta: segunda entra e ouve",
        chamadas === 2 && ouvido &&
        ouvido.transcricao === "bom dia pai");
      confere("ganhou sem esperar teto da primeira (" +
        gasto + "ms < 400ms)", gasto < 400);
    }
    // 2) Primeira responde rapido: segunda nem e chamada
    //    (nao gasta cota a toa).
    {
      let chamadas = 0;
      global.fetch = async () => {
        chamadas++;
        return resposta("FALADO: oi\nTOM: zoando");
      };
      const ouvido = await rag.ouvirAudio(
        Buffer.from("x"), "audio/ogg", "");
      confere("primeira rapida: so uma chamada",
        chamadas === 1 && ouvido.transcricao === "oi");
    }
    // 3) Falha rapida 429: proxima entra na hora.
    {
      let chamadas = 0;
      global.fetch = async () => {
        chamadas++;
        if (chamadas === 1)
          return { ok: false, status: 429,
            json: async () => ({}) };
        return resposta("transcricao direta");
      };
      const texto = await rag.transcreverAudio(
        Buffer.from("x"), "audio/ogg");
      confere("429 rapido: segunda chave transcreve",
        chamadas === 2 && texto === "transcricao direta");
    }
    // 4) As duas penduram: erro honesto dentro do teto
    //    total, sem segunda rodada prendendo a fila.
    {
      let chamadas = 0;
      const t0 = Date.now();
      global.fetch = async (url, opcoes) => {
        chamadas++;
        return pendurado(opcoes);
      };
      let erro = null;
      try {
        await rag.ouvirAudio(Buffer.from("x"),
          "audio/ogg", "");
      } catch (e) { erro = e; }
      const gasto = Date.now() - t0;
      confere("duas penduradas: demorou demais honesto",
        !!erro && /demorou demais/.test(erro.message));
      confere("sem rodada extra: so 2 chamadas",
        chamadas === 2);
      confere("fila solta dentro do teto (" + gasto +
        "ms <= 700ms)", gasto <= 700);
    }
    // 5) 429 nas duas, segunda rodada ouve (conserto
    //    anterior continua valendo).
    {
      let chamadas = 0;
      global.fetch = async () => {
        chamadas++;
        if (chamadas <= 2)
          return { ok: false, status: 429,
            json: async () => ({}) };
        return resposta("FALADO: voltei\nTOM: firme");
      };
      const ouvido = await rag.ouvirAudio(
        Buffer.from("x"), "audio/ogg", "");
      confere("429 nas duas: segunda rodada ouve",
        chamadas === 3 && ouvido.transcricao === "voltei");
    }
    // 6) Os 3 juntos: Casa confirma audio e ganha das
    //    duas Gemini penduradas.
    {
      process.env.CASA_TURQUESA_URL =
        "https://casa-teste.exemplo";
      process.env.DIAMANTE_BLACK_KEY = "chave-teste-casa";
      let chamadas = 0, casaChamou = false;
      global.fetch = async (url, opcoes) => {
        chamadas++;
        if (String(url).includes("casa-teste")) {
          casaChamou = true;
          const corpo = JSON.parse(opcoes.body);
          confere("Casa recebe audio no campo audio",
            /^data:audio\/ogg;base64,/.test(corpo.audio));
          return { ok: true, status: 200,
            json: async () => ({ audio_recebido: true,
              resposta: "FALADO: ouvi na Casa\nTOM: firme" }) };
        }
        return pendurado(opcoes);
      };
      const ouvido = await rag.ouvirAudio(
        Buffer.from("x"), "audio/ogg", "");
      confere("3 juntos: Casa confirmou e ganhou",
        casaChamou && chamadas === 3 && ouvido &&
        ouvido.transcricao === "ouvi na Casa");
    }
    // 7) Casa responde SEM confirmar audio: nao conta
    //    como ouvido; Gemini ganha.
    {
      let chamadas = 0;
      global.fetch = async (url, opcoes) => {
        chamadas++;
        if (String(url).includes("casa-teste"))
          return { ok: true, status: 200,
            json: async () => ({
              resposta: "FALADO: inventado\nTOM: falso" }) };
        await new Promise((r) => setTimeout(r, 20));
        return resposta("FALADO: gemini ouviu\nTOM: paz");
      };
      const ouvido = await rag.ouvirAudio(
        Buffer.from("x"), "audio/ogg", "");
      confere("Casa sem confirmar nao finge ouvido",
        ouvido && ouvido.transcricao === "gemini ouviu");
      delete process.env.CASA_TURQUESA_URL;
      delete process.env.DIAMANTE_BLACK_KEY;
    }
  } finally { global.fetch = fetchReal; }
  console.log(passou + "/" + total);
  if (passou !== total) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
