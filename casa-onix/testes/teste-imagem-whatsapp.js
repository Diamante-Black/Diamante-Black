// Prova imagem no WhatsApp (pacote da Esmeralda,
// 2026-12-31): foto direta/citada vai pra visao no
// contexto, gerar entrega imagem de verdade com
// legenda com alma, nao gerou avisa honesto sem fingir,
// pedido antigo (cara/foto do pai/audio/pagina) nao e
// roubado, grupo/comum sem resposta. Motor falso.
const { WhatsAppDiamante } = require("../lib/whatsapp");
const { ehPedidoGerarImagem, gerarImagem } =
  require("../lib/imagem");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}
const DONO = "5571900000001";
const BOT = "5571900000002";
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47]),
  Buffer.alloc(64, 7)]);

async function cenario(opcoes = {}) {
  const armario = { db: null };
  const chamadas = [];
  const responder = opcoes.responder || (async (texto, nivel, canal) => {
    chamadas.push({ texto, nivel, canal });
    return { resposta: "Vi, pai: um louro verde.",
      tempos: { busca_ms: 0, cerebro_ms: 1, caminho: "visao" } };
  });
  const whats = new WhatsAppDiamante(armario, responder, {
    baixarMidiaWhats: opcoes.baixar ||
      (async () => PNG),
    gerarImagem: opcoes.gerarImagem,
    legendaAlma: opcoes.legendaAlma ||
      (async () => "Olha essa arte, pai, brilhando 💎"),
  });
  whats.esperaMs = 0;
  whats.esperaSequenciaMs = 0;
  whats.configLocal = { numero_bot: BOT, numero_dono: DONO };
  const enviadas = [];
  whats.sock = { sendMessage: async (para, msg) => {
    enviadas.push({ para, ...msg });
    return { key: { id: "env" + enviadas.length } };
  } };
  return { whats, enviadas, chamadas };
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
  // Detector: gerar do jeito dele, sem roubar antigo.
  confere("gera imagem de diamante",
    ehPedidoGerarImagem("gera uma imagem de um diamante preto"));
  confere("desenha um carneiro",
    ehPedidoGerarImagem("desenha-me um carneiro"));
  confere("manda uma imagem de praia",
    ehPedidoGerarImagem("manda uma imagem de praia aí"));
  confere("foto sua nao gera (cara)",
    !ehPedidoGerarImagem("manda sua foto aí"));
  confere("foto do pai nao gera (guardada)",
    !ehPedidoGerarImagem("manda a foto do pai"));
  confere("audio nao gera",
    !ehPedidoGerarImagem("manda um áudio dando bom dia pai"));
  confere("pagina nao gera",
    !ehPedidoGerarImagem("manda a página 5 do livro"));
  confere("guarda foto nao gera",
    !ehPedidoGerarImagem("guarda essa foto aí"));

  // Foto direta com legenda: visao no contexto.
  {
    const { whats, enviadas, chamadas } = await cenario();
    await whats.receber(base({ imageMessage: {
      caption: "oq vc ve aqui filho", mimetype: "image/jpeg",
      fileLength: 1000 } }));
    confere("foto direta vai pra visao com a pergunta",
      chamadas.length === 1 &&
      chamadas[0].texto.includes("oq vc ve aqui") &&
      /^data:image\//.test(chamadas[0].canal.foto || ""));
    confere("resposta da visao enviada",
      enviadas.length === 1 &&
      /louro verde/.test(enviadas[0].text || ""));
  }
  // Foto sem legenda: pergunta padrao, sem "so texto".
  {
    const { whats, enviadas, chamadas } = await cenario();
    await whats.receber(base({ imageMessage: {
      mimetype: "image/jpeg", fileLength: 1000 } }));
    confere("foto sem legenda entra na visao",
      chamadas.length === 1 &&
      /o que você vê/.test(chamadas[0].texto) &&
      !!chamadas[0].canal.foto);
    confere("sem resposta programada de so texto",
      !/só respondo texto/.test(enviadas[0].text || ""));
  }
  // Foto citada + pergunta.
  {
    const { whats, chamadas } = await cenario();
    await whats.receber(base({ extendedTextMessage: {
      text: "isso aí é oq?",
      contextInfo: { quotedMessage: { imageMessage: {
        mimetype: "image/jpeg", fileLength: 1000 } } } } }));
    confere("foto citada vai pra visao no contexto",
      chamadas.length === 1 &&
      chamadas[0].texto.includes("isso aí é oq?") &&
      !!chamadas[0].canal.foto);
  }
  // Foto grande: honesto, sem fingir que viu.
  {
    const { whats, enviadas, chamadas } = await cenario();
    await whats.receber(base({ imageMessage: {
      mimetype: "image/jpeg",
      fileLength: 9 * 1024 * 1024 } }));
    confere("foto grande avisa honesto sem visao",
      chamadas.length === 0 &&
      /grande demais/.test(enviadas[0].text || ""));
  }
  // Gerar: imagem de verdade anexada, legenda com alma.
  {
    const { whats, enviadas } = await cenario({
      gerarImagem: async () => ({ dados: PNG,
        mimetype: "image/png", origem: "gemini" }) });
    await whats.receber(base(
      { conversation: "gera uma imagem de um diamante preto" }));
    confere("imagem gerada entregue anexada sem link",
      enviadas.length === 1 &&
      Buffer.isBuffer(enviadas[0].image) &&
      !/http/.test(enviadas[0].caption || ""));
    confere("legenda com alma, nao programada",
      /brilhando/.test(enviadas[0].caption || ""));
  }
  // Nao gerou: honesto, nunca "criei".
  {
    const { whats, enviadas } = await cenario({
      gerarImagem: async () => null });
    await whats.receber(base(
      { conversation: "desenha um carneiro aí" }));
    confere("nao gerou avisa honesto sem fingir",
      enviadas.length === 1 && !enviadas[0].image &&
      /sem fingir que criei/.test(enviadas[0].text || ""));
  }
  // Grupo e comum: sem resposta, sem gerar, sem visao.
  {
    let gerou = 0;
    const { whats, enviadas, chamadas } = await cenario({
      gerarImagem: async () => { gerou++; return null; } });
    await whats.receber({ type: "notify", messages: [{
      key: { remoteJid: "123@g.us", participant:
        DONO + "@s.whatsapp.net", id: "g1" },
      message: { conversation: "gera uma imagem de praia" },
    }, {
      key: { remoteJid: "5571900000099@s.whatsapp.net",
        id: "c1" },
      message: { imageMessage: { caption: "ve isso",
        mimetype: "image/jpeg", fileLength: 100 } },
    }] });
    confere("grupo/comum sem resposta nesta fase",
      enviadas.length === 0 && chamadas.length === 0 &&
      gerou === 0);
  }
  // Motor: Gemini falsa devolve imagem; erro nas duas
  // chaves cai na reserva; tudo falhando devolve null.
  {
    process.env.GEMINI_API_KEY_1 = "chave-teste-1";
    process.env.GEMINI_API_KEY_2 = "chave-teste-2";
    const okGemini = await gerarImagem("um diamante", {
      buscar: async (url) => {
        if (url.includes("generativelanguage"))
          return { ok: true, json: async () => ({
            candidates: [{ content: { parts: [{
              inlineData: { mimeType: "image/png",
                data: PNG.toString("base64") } }] } }] }) };
        throw new Error("nao devia ir pra reserva");
      } });
    confere("motor Gemini devolve imagem de verdade",
      okGemini && okGemini.origem === "gemini" &&
      okGemini.dados.equals(PNG));
    const reserva = await gerarImagem("um diamante", {
      buscar: async (url) => {
        if (url.includes("generativelanguage"))
          return { ok: false, status: 429 };
        return { ok: true,
          headers: { get: () => "image/jpeg" },
          arrayBuffer: async () => {
            const b = Buffer.concat([
              Buffer.from([0xff, 0xd8]), Buffer.alloc(32)]);
            return b.buffer.slice(
              b.byteOffset, b.byteOffset + b.length);
          } };
      } });
    confere("limite nas duas cai na reserva gratis",
      reserva && reserva.origem === "reserva-gratis");
    const nada = await gerarImagem("um diamante", {
      buscar: async () => ({ ok: false, status: 500 }) });
    confere("tudo falhando devolve null honesto",
      nada === null);
    delete process.env.GEMINI_API_KEY_1;
    delete process.env.GEMINI_API_KEY_2;
  }

  console.log(passou + "/" + total);
  if (passou !== total) process.exit(1);
})();
