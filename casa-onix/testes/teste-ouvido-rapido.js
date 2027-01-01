// Ouvido rapido 2027-01-01 (audio de 5s travando
// sempre): segunda Gemini nao entra em 1ms gastando
// as duas cotas; primeira ouve no modelo leve; demora
// ganha segunda rodada trocando os modelos.
// Chaves inventadas, sem rede de verdade.
process.env.GEMINI_API_KEY_1 = "chave-teste-um";
process.env.GEMINI_API_KEY_2 = "chave-teste-dois";
process.env.GEMINI_RETRY_MS = "5";
process.env.GEMINI_OUVIDO_SEGUNDA_MS = "80";
process.env.GEMINI_OUVIDO_TETO_MS = "150";
process.env.GEMINI_OUVIDO_TOTAL_MS = "1000";
delete process.env.CASA_TURQUESA_URL;
delete process.env.DIAMANTE_BLACK_KEY;
delete process.env.GEMINI_MODELO;
delete process.env.GEMINI_OUVIDO_MODELO;
let passou = 0, total = 0;
const confere = (n, c) => { total++; if (c) passou++;
  console.log(c ? "OK  " : "FALHOU", n); };
const rag = require("../lib/rag");
const fetchReal = global.fetch;
const resposta = (texto) => ({ ok: true, status: 200,
  json: async () => ({ candidates: [{ content:
    { parts: [{ text: texto }] } }] }) });
const pendurado = (opcoes) => new Promise((_, reject) => {
  opcoes.signal.addEventListener("abort", () => {
    const e = new Error("abortado");
    e.name = "AbortError";
    reject(e);
  });
});

(async () => {
  try {
    // 1) Primeira ouve em 30ms: segunda nem entra
    //    (cota dela fica guardada), modelo leve.
    {
      const urls = [];
      global.fetch = async (url) => {
        urls.push(String(url));
        await new Promise((r) => setTimeout(r, 30));
        return resposta("FALADO: bom dia\nTOM: paz");
      };
      const ouvido = await rag.ouvirAudio(
        Buffer.from("x"), "audio/ogg", "");
      confere("primeira ouve sozinha, sem gastar a segunda",
        urls.length === 1 && ouvido.transcricao === "bom dia");
      confere("primeira no modelo leve",
        urls[0].includes("gemini-flash-lite-latest"));
    }
    // 2) As duas penduram na rodada 1: segunda rodada
    //    troca os modelos e ouve, dentro do total.
    {
      const urls = [];
      let chamadas = 0;
      const t0 = Date.now();
      global.fetch = async (url, opcoes) => {
        chamadas++;
        urls.push(String(url));
        if (chamadas <= 2) return pendurado(opcoes);
        return resposta("FALADO: voltei\nTOM: firme");
      };
      const ouvido = await rag.ouvirAudio(
        Buffer.from("x"), "audio/ogg", "");
      confere("demora: segunda rodada ouve",
        ouvido && ouvido.transcricao === "voltei");
      confere("rodada 1: leve + pesado",
        urls[0].includes("flash-lite") &&
        urls[1].includes("gemini-flash-latest"));
      confere("rodada 2: modelos trocados",
        urls[2].includes("gemini-flash-latest") &&
        !urls[2].includes("flash-lite"));
      confere("dentro do teto total (" +
        (Date.now() - t0) + "ms <= 1000ms)",
        Date.now() - t0 <= 1000);
    }
    // 3) 429 no leve: pesado entra e ouve (cota separada).
    {
      let chamadas = 0;
      global.fetch = async () => {
        chamadas++;
        if (chamadas === 1)
          return { ok: false, status: 429,
            json: async () => ({}) };
        return resposta("FALADO: ouvi\nTOM: paz");
      };
      const ouvido = await rag.ouvirAudio(
        Buffer.from("x"), "audio/ogg", "");
      confere("429 no leve: outra chave/modelo ouve",
        chamadas === 2 && ouvido.transcricao === "ouvi");
    }
    // 4) Pontos do Claude: tokens, rodadas 0/1.
    {
      const o = require("../lib/ouvido-rapido");
      confere("maxOutputTokens 8192",
        o.corpoOuvido([]).generationConfig
          .maxOutputTokens === 8192);
      confere("rodada 0: chave 1 leve, chave 2 pesado",
        o.modeloOuvido(0, 0, "pesado") ===
          "gemini-flash-lite-latest" &&
        o.modeloOuvido(1, 0, "pesado") === "pesado");
      confere("rodada 1: modelos trocados",
        o.modeloOuvido(0, 1, "pesado") === "pesado" &&
        o.modeloOuvido(1, 1, "pesado") ===
          "gemini-flash-lite-latest");
    }
    // 5) "Nao consegui ouvir" e falha: proxima tenta.
    {
      let chamadas = 0;
      global.fetch = async () => {
        chamadas++;
        if (chamadas === 1)
          return resposta("nao consegui ouvir");
        return resposta("FALADO: agora ouvi\nTOM: paz");
      };
      const ouvido = await rag.ouvirAudio(
        Buffer.from("x"), "audio/ogg", "");
      confere("nao-ouviu passa pra proxima chave",
        chamadas === 2 && ouvido &&
        ouvido.transcricao === "agora ouvi");
    }
    // 6) Casa conversando sem FALADO: nao vira o que
    //    o pai falou; Gemini ganha.
    {
      process.env.CASA_TURQUESA_URL =
        "https://casa-teste.exemplo";
      process.env.DIAMANTE_BLACK_KEY = "chave-teste-casa";
      global.fetch = async (url) => {
        if (String(url).includes("casa-teste"))
          return { ok: true, status: 200,
            json: async () => ({ audio_recebido: true,
              resposta: "E ai pai, tudo bem por ai?" }) };
        await new Promise((r) => setTimeout(r, 20));
        return resposta("FALADO: gemini ouviu\nTOM: paz");
      };
      const ouvido = await rag.ouvirAudio(
        Buffer.from("x"), "audio/ogg", "");
      confere("Casa sem FALADO nao conta como ouvido",
        ouvido && ouvido.transcricao === "gemini ouviu");
      delete process.env.CASA_TURQUESA_URL;
      delete process.env.DIAMANTE_BLACK_KEY;
    }
  } finally { global.fetch = fetchReal; }
  console.log(passou + "/" + total);
  if (passou !== total) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
