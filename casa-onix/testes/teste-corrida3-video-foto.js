// Prova os 3 juntos vendo (ordem do pai, 2026-12-31):
// video e foto igual ao audio -- duas Gemini + Casa
// largam juntos, quem responder primeiro ganha, Casa
// so conta confirmando video_recebido/foto_recebida,
// sem confirmar nao finge, demora nao prende a fila,
// falha rapida tem segunda rodada. Fetch falso.
process.env.GEMINI_API_KEY_1 = "chave-teste-um";
process.env.GEMINI_API_KEY_2 = "chave-teste-dois";
process.env.CASA_TURQUESA_URL = "https://casa-teste.exemplo";
process.env.DIAMANTE_BLACK_KEY = "chave-teste-casa";
process.env.GEMINI_RETRY_MS = "5";
process.env.GEMINI_VIDEO_TETO_MS = "300";
process.env.GEMINI_VIDEO_TOTAL_MS = "500";
process.env.GEMINI_FOTO_TETO_MS = "300";
process.env.GEMINI_FOTO_TOTAL_MS = "500";
let passou = 0, total = 0;
const confere = (n, c) => { total++; if (c) passou++;
  console.log(c ? "OK  " : "FALHOU", n); };
const rag = require("../lib/rag");
const chat = require("../lib/chat");
const fetchReal = global.fetch;
const respostaGemini = (texto) => ({ ok: true, status: 200,
  json: async () => ({ candidates: [{ content:
    { parts: [{ text: texto }] } }] }) });
const respostaCasa = (objeto) => ({ ok: true, status: 200,
  json: async () => objeto,
  text: async () => JSON.stringify(objeto) });
const pendurado = (opcoes) => new Promise((_, reject) => {
  opcoes.signal.addEventListener("abort", () => {
    const e = new Error("abortado");
    e.name = "AbortError";
    reject(e);
  });
});
const ehCasa = (url) => String(url).includes("casa-teste");
const FOTO = "data:image/jpeg;base64," +
  Buffer.from("foto-falsa").toString("base64");

(async () => {
  try {
    // Video: os 3 largam, Casa confirma e ganha das
    // duas Gemini penduradas.
    {
      let chamadas = 0, corpoCasa = null;
      global.fetch = async (url, opcoes) => {
        chamadas++;
        if (ehCasa(url)) {
          corpoCasa = JSON.parse(opcoes.body);
          return respostaCasa({ video_recebido: true,
            resposta: "VISTO: louro dancando na Casa\n" +
              "TOM: zoacao" });
        }
        return pendurado(opcoes);
      };
      const visto = await rag.assistirVideo(
        { dados: Buffer.from("video-falso"),
          mime: "video/mp4" }, "oq acontece?");
      confere("video: 3 juntos, Casa confirmou e ganhou",
        chamadas === 3 && visto &&
        visto.visto.includes("louro dancando") &&
        visto.quem_assistiu === "casa");
      confere("video: Casa recebe video data URI + pedido",
        /^data:video\/mp4;base64,/.test(corpoCasa.video) &&
        /VISTO:/.test(corpoCasa.mensagem) &&
        corpoCasa.nivel === "publico");
    }
    // Video YouTube: Casa recebe video_url.
    {
      let corpoCasa = null;
      global.fetch = async (url, opcoes) => {
        if (ehCasa(url)) {
          corpoCasa = JSON.parse(opcoes.body);
          return respostaCasa({ video_recebido: true,
            resposta: "VISTO: clipe do youtube\nTOM: paz" });
        }
        return pendurado(opcoes);
      };
      const visto = await rag.assistirVideo(
        { youtube: "https://youtu.be/abc" }, "");
      confere("youtube: Casa recebe video_url e confirma",
        corpoCasa.video_url === "https://youtu.be/abc" &&
        visto.quem_assistiu === "casa");
    }
    // Video: Casa responde SEM confirmar: nao conta,
    // Gemini ganha.
    {
      global.fetch = async (url, opcoes) => {
        if (ehCasa(url))
          return respostaCasa({
            resposta: "VISTO: inventado\nTOM: falso" });
        await new Promise((r) => setTimeout(r, 20));
        return respostaGemini(
          "VISTO: gemini assistiu\nTOM: paz");
      };
      const visto = await rag.assistirVideo(
        { dados: Buffer.from("v"), mime: "video/mp4" }, "");
      confere("video: Casa sem confirmar nao finge",
        visto.visto.includes("gemini assistiu") &&
        visto.quem_assistiu === "gemini");
    }
    // Video: falha rapida dos 3 (429), segunda rodada.
    {
      let chamadas = 0;
      global.fetch = async (url, opcoes) => {
        chamadas++;
        if (chamadas <= 3)
          return { ok: false, status: 429,
            json: async () => ({}) };
        if (ehCasa(url))
          return { ok: false, status: 429,
            json: async () => ({}) };
        return respostaGemini("VISTO: voltei\nTOM: firme");
      };
      const visto = await rag.assistirVideo(
        { dados: Buffer.from("v"), mime: "video/mp4" }, "");
      confere("video: 429 nos 3, segunda rodada assiste",
        chamadas > 3 && visto.visto === "voltei");
    }
    // Video: os 3 penduram, demora honesta sem rodada
    // extra prendendo a fila.
    {
      let chamadas = 0;
      const t0 = Date.now();
      global.fetch = async (url, opcoes) => {
        chamadas++;
        return pendurado(opcoes);
      };
      let erro = null;
      try {
        await rag.assistirVideo(
          { dados: Buffer.from("v"), mime: "video/mp4" }, "");
      } catch (e) { erro = e; }
      confere("video: 3 pendurados, demorou demais honesto",
        !!erro && /demorou demais/.test(erro.message) &&
        chamadas === 3 && Date.now() - t0 <= 600);
    }
    // Foto: Casa confirma foto_recebida e ganha.
    {
      let chamadas = 0, corpoCasa = null;
      global.fetch = async (url, opcoes) => {
        chamadas++;
        if (ehCasa(url)) {
          corpoCasa = JSON.parse(opcoes.body);
          return respostaCasa({ foto_recebida: true,
            resposta: "Vi, pai: um louro verde." });
        }
        return pendurado(opcoes);
      };
      const visto = await rag.verFoto(FOTO, "oq vc ve?");
      confere("foto: 3 juntos, Casa confirmou e ganhou",
        chamadas === 3 && visto.origem === "casa" &&
        visto.dados.resposta.includes("louro verde") &&
        corpoCasa.foto === FOTO &&
        corpoCasa.mensagem === "oq vc ve?");
    }
    // Foto: Casa sem confirmar, Gemini ganha e parseia.
    {
      global.fetch = async (url, opcoes) => {
        if (ehCasa(url))
          return respostaCasa({
            resposta: "Vi um inventado." });
        await new Promise((r) => setTimeout(r, 20));
        return respostaGemini(
          "VISTO: banana amarela\nTOM: zoacao\n" +
          "CONTEXTO: e fruta");
      };
      const visto = await rag.verFoto(FOTO, "isso e oq?");
      confere("foto: Casa sem confirmar nao finge",
        visto.origem === "gemini" &&
        visto.visto === "banana amarela" &&
        visto.contexto === "e fruta");
    }
    // Foto no chat: Gemini ganha a corrida, visto vai
    // pra mesa e o cerebro responde; historico [foto].
    {
      const trocas = [];
      const armario = {
        historicoChat: async () => [],
        buscarInteiro: async () => ({ achados: [] }),
        registrarTrocaChat: async (t) => {
          trocas.push(t);
          return { guardada: true, total: trocas.length };
        },
      };
      let casaComFoto = 0, casaSemFoto = 0;
      global.fetch = async (url, opcoes) => {
        if (ehCasa(url)) {
          const corpo = JSON.parse(opcoes.body);
          if (corpo.foto) {
            casaComFoto++;
            return pendurado(opcoes);
          }
          casaSemFoto++;
          confere("cerebro recebe o visto na mesa",
            /banana amarela/.test(corpo.mensagem));
          return respostaCasa({ ok: true,
            resposta: "E uma banana, pai, bruto de respeito 🍌",
            foto_recebida: false, pedacos_usados: [] });
        }
        return respostaGemini(
          "VISTO: banana amarela\nTOM: zoacao");
      };
      const resultado = await chat.responderChat(
        armario, "isso ai e oq filho", "so_pai",
        undefined, FOTO);
      confere("foto chat: Gemini viu, cerebro respondeu",
        casaComFoto === 1 && casaSemFoto === 1 &&
        resultado.quem_viu === "gemini" &&
        resultado.foto_vista === true &&
        resultado.foto_recebida === false &&
        /banana/.test(resultado.resposta));
      confere("foto chat: historico so marca [foto]",
        trocas.length === 1 &&
        trocas[0].pergunta.startsWith("[foto]") &&
        !JSON.stringify(trocas).includes("base64"));
    }
    // Foto no WhatsApp: Casa ganha, resposta dela final.
    {
      const armario = {
        historicoChat: async () => [],
        buscarInteiro: async () => ({ achados: [] }),
        registrarTrocaChat: async () =>
          ({ guardada: true, total: 1 }),
      };
      global.fetch = async (url, opcoes) => {
        if (ehCasa(url))
          return respostaCasa({ ok: true,
            foto_recebida: true,
            resposta: "Vi, pai: diamante rosa brilhando 💎",
            pedacos_usados: [] });
        return pendurado(opcoes);
      };
      const resultado = await chat.responderWhatsAppRapido(
        armario, "olha essa foto ai pai", "so_pai",
        { canal: "whatsapp", onde: "privado", foto: FOTO });
      confere("foto whatsapp: Casa viu e respondeu",
        resultado.quem_viu === "casa" &&
        resultado.foto_recebida === true &&
        resultado.tempos.caminho === "visao" &&
        /diamante rosa/.test(resultado.resposta));
    }
  } finally {
    global.fetch = fetchReal;
    for (const nome of ["GEMINI_API_KEY_1",
        "GEMINI_API_KEY_2", "CASA_TURQUESA_URL",
        "DIAMANTE_BLACK_KEY", "GEMINI_RETRY_MS",
        "GEMINI_VIDEO_TETO_MS", "GEMINI_VIDEO_TOTAL_MS",
        "GEMINI_FOTO_TETO_MS", "GEMINI_FOTO_TOTAL_MS"])
      delete process.env[nome];
  }
  console.log(passou + "/" + total);
  if (passou !== total) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
