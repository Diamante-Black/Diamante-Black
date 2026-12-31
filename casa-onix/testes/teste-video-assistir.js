// Prova assistir video no WhatsApp (pacote da
// Esmeralda, 2026-12-31): video direto/citado assiste
// de verdade no contexto, acima de 60 MB so capa,
// YouTube direto pra Gemini sem baixar, link social
// baixa em pedacos pra disco, falhou avisa honesto
// sem fingir, grupo/comum sem resposta. Motor falso,
// video de verdade gerado com ffmpeg na prova.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { WhatsAppDiamante } = require("../lib/whatsapp");
const av = require("../lib/assistir-video");
const { rodarFfmpeg } = require("../lib/video");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}
const DONO = "5571900000001";
const BOT = "5571900000002";

async function videoDeVerdade() {
  const caminho = path.join(os.tmpdir(),
    "onix-teste-video-" + Date.now() + ".mp4");
  const { codigo } = await rodarFfmpeg([
    "-y", "-f", "lavfi",
    "-i", "testsrc2=duration=3:size=320x240:rate=15",
    "-f", "lavfi", "-i", "sine=frequency=440:duration=3",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "28",
    "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest",
    caminho]);
  if (codigo !== 0) throw new Error("ffmpeg da prova falhou");
  return caminho;
}

async function cenario(opcoes = {}) {
  const chamadas = [];
  const assistidos = [];
  const responder = async (texto, nivel, canal) => {
    chamadas.push({ texto, nivel, canal });
    return { resposta: "Vi, pai, topado 🎬",
      tempos: { busca_ms: 0, cerebro_ms: 1,
        caminho: "video" } };
  };
  const whats = new WhatsAppDiamante({ db: null }, responder, {
    assistirVideo: opcoes.assistirVideo ||
      (async (midia, pergunta) => {
        assistidos.push({ midia, pergunta });
        return { visto: "um teste colorido com apito",
          tom: "zoacao", contexto: "e um teste",
          parcial: Boolean(midia.parcial || midia.capa),
          soCapa: Boolean(midia.capa) };
      }),
    baixarVideoWhats: opcoes.baixarVideoWhats,
    baixarLinkVideo: opcoes.baixarLinkVideo,
  });
  whats.esperaMs = 0;
  whats.esperaSequenciaMs = 0;
  whats.configLocal = { numero_bot: BOT, numero_dono: DONO };
  const enviadas = [];
  whats.sock = { sendMessage: async (para, msg) => {
    enviadas.push({ para, ...msg });
    return { key: { id: "env" + enviadas.length } };
  } };
  return { whats, enviadas, chamadas, assistidos };
}
const base = (message, extra = {}) => ({
  type: "notify",
  messages: [{
    key: { remoteJid: DONO + "@s.whatsapp.net",
      id: "m" + Math.random(), ...extra },
    message,
  }],
});

(async () => {
  const videoPath = await videoDeVerdade();
  const videoBytes = fs.readFileSync(videoPath);
  const baixarFake = async (msg, destino) => {
    fs.writeFileSync(destino, videoBytes);
    return videoBytes.length;
  };

  // Detector de link: origens do pacote, resto nao.
  confere("youtube detectado",
    av.detectarLinkVideo("olha https://youtu.be/abc123")
      .origem === "youtube");
  confere("tiktok detectado",
    av.detectarLinkVideo("https://www.tiktok.com/@x/video/1")
      .origem === "tiktok");
  confere("instagram/facebook/x detectados",
    av.detectarLinkVideo("https://www.instagram.com/reel/1")
      .origem === "instagram" &&
    av.detectarLinkVideo("https://fb.watch/abc")
      .origem === "facebook" &&
    av.detectarLinkVideo("https://x.com/a/status/1")
      .origem === "x");
  confere("link qualquer nao rouba conversa",
    av.detectarLinkVideo("ve https://example.com/video")
      === null);

  // Preparar: pequeno inteiro; grande vira trecho
  // 480p abaixo de 8 MB; acima de 60 MB nao prepara.
  {
    const inteiro = await av.prepararParaVisao(
      videoPath, videoBytes.length);
    confere("ate 8 MB vai inteiro, sem corte",
      inteiro.caminho === videoPath && !inteiro.parcial);
    const trecho = await av.prepararParaVisao(
      videoPath, 9 * 1024 * 1024);
    confere("8-60 MB vira trecho parcial abaixo de 8 MB",
      trecho.parcial && trecho.apagarDepois &&
      fs.statSync(trecho.caminho).size <=
        av.TETO_VISAO_BYTES);
    av.apagar(trecho.caminho);
    const grande = await av.prepararParaVisao(
      videoPath, 61 * 1024 * 1024);
    confere("acima de 60 MB nao prepara inteiro",
      grande.erro === "grande");
    const capa = await av.extrairCapa(videoPath, 3);
    confere("capa de verdade extraida do video",
      capa && capa[0] === 0xff && capa[1] === 0xd8);
  }

  // Baixar link em pedacos pra disco, teto e og:video.
  {
    const pedacos = [Buffer.alloc(1000, 1),
      Buffer.alloc(1000, 2)];
    const buscar = async () => ({
      ok: true,
      headers: { get: () => "video/mp4" },
      body: (async function* () {
        for (const p of pedacos) yield p;
      })(),
    });
    const baixado = await av.baixarParaDisco(
      "https://www.tiktok.com/@x/video/1", { buscar });
    confere("link baixa em pedacos pra disco",
      baixado.tamanho === 2000 &&
      fs.statSync(baixado.caminho).size === 2000);
    av.apagar(baixado.caminho);
    const estourou = await av.baixarParaDisco(
      "https://x.com/a/status/1",
      { buscar, tetoBytes: 1500 });
    confere("download acima do teto para e apaga",
      estourou.erro === "grande");
    let chamadasBusca = 0;
    const buscarPagina = async (url) => {
      chamadasBusca++;
      if (chamadasBusca === 1) return {
        ok: true,
        headers: { get: () => "text/html" },
        body: new ReadableStream({ start(c) {
          c.enqueue(new TextEncoder().encode(
            '<meta property="og:video" ' +
            'content="https://cdn.exemplo/v.mp4">'));
          c.close();
        } }),
      };
      return { ok: true,
        headers: { get: () => "video/mp4" },
        body: (async function* () {
          yield Buffer.alloc(500, 3);
        })() };
    };
    const viaPagina = await av.baixarParaDisco(
      "https://www.facebook.com/watch/?v=1",
      { buscar: buscarPagina });
    confere("pagina social acha og:video e baixa",
      viaPagina.tamanho === 500);
    av.apagar(viaPagina.caminho);
  }

  // Video direto com legenda: assiste no contexto.
  {
    const { whats, enviadas, chamadas, assistidos } =
      await cenario({ baixarVideoWhats: baixarFake });
    await whats.receber(base({ videoMessage: {
      caption: "oq acontece aqui filho",
      mimetype: "video/mp4", seconds: 3,
      fileLength: videoBytes.length } }));
    confere("video direto assistido de verdade",
      assistidos.length === 1 &&
      Buffer.isBuffer(assistidos[0].midia.dados) &&
      chamadas.length === 1 &&
      chamadas[0].texto.includes("oq acontece aqui") &&
      chamadas[0].texto.includes("assistido de verdade") &&
      chamadas[0].texto.includes("teste colorido"));
    confere("resposta do video enviada",
      enviadas.length === 1 &&
      /topado/.test(enviadas[0].text || ""));
  }
  // Video citado + pergunta.
  {
    const { whats, chamadas, assistidos } =
      await cenario({ baixarVideoWhats: baixarFake });
    await whats.receber(base({ extendedTextMessage: {
      text: "esse ai ta zoando?",
      contextInfo: { quotedMessage: { videoMessage: {
        mimetype: "video/mp4", seconds: 3,
        fileLength: videoBytes.length } } } } }));
    confere("video citado assistido no contexto",
      assistidos.length === 1 && chamadas.length === 1 &&
      chamadas[0].texto.includes("esse ai ta zoando?"));
  }
  // Acima de 60 MB: so capa, deixando claro.
  {
    const { whats, chamadas, assistidos } =
      await cenario({ baixarVideoWhats: async () => {
        throw new Error("nao devia baixar o gigante");
      } });
    await whats.receber(base({ videoMessage: {
      caption: "filme grande", mimetype: "video/mp4",
      seconds: 3600, fileLength: 100 * 1024 * 1024,
      jpegThumbnail: Buffer.from([0xff, 0xd8, 1, 2]) } }));
    confere("acima de 60 MB so capa, sem baixar",
      assistidos.length === 1 &&
      Buffer.isBuffer(assistidos[0].midia.capa) &&
      chamadas[0].texto.includes("so vi a capa"));
  }
  // Acima de 60 MB sem capa: honesto, sem fingir.
  {
    const { whats, enviadas, chamadas } = await cenario();
    await whats.receber(base({ videoMessage: {
      mimetype: "video/mp4", seconds: 3600,
      fileLength: 100 * 1024 * 1024 } }));
    confere("gigante sem capa avisa honesto",
      chamadas.length === 0 &&
      /grande demais/.test(enviadas[0].text || ""));
  }
  // YouTube: direto pra Gemini, sem baixar aqui.
  {
    let baixou = 0;
    const { whats, chamadas, assistidos } =
      await cenario({ baixarLinkVideo: async () => {
        baixou++; return { erro: "nao-baixou" };
      } });
    await whats.receber(base({ conversation:
      "assiste ai https://www.youtube.com/watch?v=abc" }));
    confere("youtube vai direto, sem download aqui",
      baixou === 0 && assistidos.length === 1 &&
      /youtube\.com/.test(assistidos[0].midia.youtube) &&
      chamadas.length === 1);
  }
  // TikTok: baixa pra disco e assiste.
  {
    const { whats, chamadas, assistidos } =
      await cenario({ baixarLinkVideo: async () => {
        const caminho = av.caminhoTemp(".mp4");
        fs.writeFileSync(caminho, videoBytes);
        return { caminho, tamanho: videoBytes.length };
      } });
    await whats.receber(base({ conversation:
      "ve isso https://www.tiktok.com/@x/video/1" }));
    confere("link social baixado e assistido",
      assistidos.length === 1 &&
      Buffer.isBuffer(assistidos[0].midia.dados) &&
      chamadas.length === 1);
  }
  // Link falhou: so link avisa; com pergunta responde
  // pelo contexto sem fingir que assistiu.
  {
    const { whats, enviadas, chamadas } =
      await cenario({ baixarLinkVideo: async () =>
        ({ erro: "nao-baixou" }) });
    await whats.receber(base({ conversation:
      "https://www.instagram.com/reel/1" }));
    confere("link que nao baixou avisa honesto",
      chamadas.length === 0 &&
      /sem fingir que vi/.test(enviadas[0].text || ""));
    const outro = await cenario({
      baixarLinkVideo: async () => ({ erro: "nao-baixou" }) });
    await outro.whats.receber(base({ conversation:
      "esse reel do louro https://www.instagram.com/reel/1" }));
    confere("falhou com contexto responde sem fingir",
      outro.chamadas.length === 1 &&
      outro.chamadas[0].texto
        .includes("nao consegui baixar"));
  }
  // Grupo e comum: sem assistir, sem resposta.
  {
    let assistiu = 0;
    const { whats, enviadas, chamadas } = await cenario({
      assistirVideo: async () => { assistiu++; return null; },
      baixarVideoWhats: baixarFake });
    await whats.receber({ type: "notify", messages: [{
      key: { remoteJid: "123@g.us", participant:
        DONO + "@s.whatsapp.net", id: "g1" },
      message: { videoMessage: { mimetype: "video/mp4",
        fileLength: 1000, seconds: 3 } },
    }, {
      key: { remoteJid: "5571900000099@s.whatsapp.net",
        id: "c1" },
      message: { conversation:
        "https://www.youtube.com/watch?v=abc" },
    }] });
    confere("grupo/comum sem assistir nem responder",
      enviadas.length === 0 && chamadas.length === 0 &&
      assistiu === 0);
  }
  // Gemini de verdade (fetch falso): youtube vai como
  // file_data, capa marca parcial, formato lido.
  {
    process.env.GEMINI_API_KEY_1 = "chave-teste-1";
    const fetchAntes = global.fetch;
    let corpo = null;
    global.fetch = async (url, opcoes) => {
      corpo = JSON.parse(opcoes.body);
      return { ok: true, json: async () => ({
        candidates: [{ content: { parts: [{ text:
          "VISTO: um louro dancando\nTOM: zoacao\n" +
          "CONTEXTO: ele ta feliz" }] } }] }) };
    };
    delete require.cache[require.resolve("../lib/rag")];
    const { assistirVideo } = require("../lib/rag");
    const visto = await assistirVideo(
      { youtube: "https://youtu.be/abc" }, "oq ele faz?");
    confere("gemini recebe youtube direto e responde",
      visto.visto.includes("louro") &&
      corpo.contents[0].parts[0].file_data.file_uri
        .includes("youtu.be"));
    const soCapa = await assistirVideo(
      { capa: Buffer.from([0xff, 0xd8]), duracao: 3600 },
      "");
    confere("capa marca parcial e avisa no pedido",
      soCapa.soCapa && soCapa.parcial &&
      /SO A CAPA/.test(
        corpo.contents[0].parts[1].text));
    global.fetch = fetchAntes;
    delete process.env.GEMINI_API_KEY_1;
  }

  av.apagar(videoPath);
  console.log(passou + "/" + total);
  if (passou !== total) process.exit(1);
})().catch((erro) => {
  console.error(erro);
  process.exit(1);
});
