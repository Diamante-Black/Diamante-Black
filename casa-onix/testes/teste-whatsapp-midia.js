// Prova midia no WhatsApp (2026-12-30, prova do pai:
// pediu "manda sua imagem ai" e veio so texto). Motor
// falso: cara manda imagem, foto/video do armario mandam
// midia, nao achou nao finge, citado vira contexto.
const { WhatsAppDiamante } = require("../lib/whatsapp");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}
const DONO = "5571900000001";
const BOT = "5571900000002";

async function cenario(responder, armarioExtra) {
  const armario = {
    db: null,
    async obterImagem(id) {
      return id === "img1"
        ? { ficha: {}, dados: Buffer.from("foto-falsa") } : null;
    },
    async obterVideo(id) {
      return id === "vid1"
        ? { ficha: {}, dados: Buffer.from("video-falso") } : null;
    },
    ...(armarioExtra || {}),
  };
  const whats = new WhatsAppDiamante(armario, responder, {});
  whats.esperaMs = 0;
  whats.configLocal = { numero_bot: BOT, numero_dono: DONO };
  const enviadas = [];
  whats.sock = { sendMessage: async (para, msg) => {
    enviadas.push({ para, ...msg });
  } };
  return { whats, enviadas };
}
const msgDono = (texto, citado) => ({
  type: "notify",
  messages: [{
    key: { remoteJid: DONO + "@s.whatsapp.net",
      id: "m" + Math.random() },
    message: citado
      ? { extendedTextMessage: { text: texto, contextInfo: {
          quotedMessage: { conversation: citado } } } }
      : { conversation: texto },
  }],
});

(async () => {
  // Cara dele: imagem anexada com legenda, sem "embaixo".
  {
    const { whats, enviadas } = await cenario(async () => ({
      resposta: "Sou assim, pai. 💎 Tá aí minha cara embaixo.",
      imagem: { url: "/cara-diamante-black.png",
        titulo: "Diamante Black" },
      tempos: { busca_ms: 0, cerebro_ms: 1, caminho: "completo" },
    }));
    await whats.receber(msgDono("Manda sua imagem aí"));
    confere("cara manda imagem de verdade com legenda curta",
      enviadas.length === 1 && Buffer.isBuffer(enviadas[0].image) &&
      enviadas[0].image.length > 1000 &&
      /Sou assim, pai/.test(enviadas[0].caption) &&
      !/embaixo/.test(enviadas[0].caption));
    confere("log registra midia enviada (imagem)",
      whats.logs.some((l) => /midia enviada pro dono \(imagem\)/.test(l)));
  }
  // Foto do armario pelo id.
  {
    const { whats, enviadas } = await cenario(async () => ({
      resposta: "Achei no armário: foto do pai. Tá aí embaixo.",
      imagem: { id: "img1", titulo: "foto do pai" },
    }));
    await whats.receber(msgDono("manda a foto do pai"));
    confere("foto do armario manda imagem",
      enviadas.length === 1 &&
      enviadas[0].image.toString() === "foto-falsa");
  }
  // Video do armario pelo id.
  {
    const { whats, enviadas } = await cenario(async () => ({
      resposta: "Achei no armário: rei do pedaço. Tá aí embaixo, aperta o play. 🎬",
      video: { id: "vid1", titulo: "rei do pedaço" },
    }));
    await whats.receber(msgDono("manda o video do rei do pedaço"));
    confere("video do armario manda video",
      enviadas.length === 1 &&
      enviadas[0].video.toString() === "video-falso" &&
      enviadas[0].mimetype === "video/mp4");
  }
  // Nao achou: honesto, sem fingir anexo.
  {
    const { whats, enviadas } = await cenario(async () => ({
      resposta: "Achei no armário: sumida. Tá aí embaixo.",
      imagem: { id: "nao-existe", titulo: "sumida" },
    }));
    await whats.receber(msgDono("manda a foto sumida"));
    confere("nao achou nao finge: texto honesto sem imagem",
      enviadas.length === 1 && !enviadas[0].image &&
      /não achei essa mídia/.test(enviadas[0].text));
  }
  // Citado vira contexto da pergunta.
  {
    let recebido = "";
    const { whats, enviadas } = await cenario(async (texto) => {
      recebido = texto;
      return { resposta: "Entendi, pai." };
    });
    await whats.receber(msgDono("e isso aqui?",
      "Meu pai é o oficial Anderson"));
    confere("citado entra como contexto",
      recebido.includes("[citando:") &&
      recebido.includes("oficial Anderson") &&
      recebido.includes("e isso aqui?") &&
      enviadas.length === 1 && enviadas[0].text === "Entendi, pai.");
    confere("log registra citado como contexto",
      whats.logs.some((l) => /citada entrou como contexto/.test(l)));
  }

  // Legenda limpa: titulo cortado nao vai pra legenda.
  {
    const { whats, enviadas } = await cenario(async () => ({
      resposta: "Achei no armário: Pai Criador Meste do " +
        "Diamante Black Ande. Tá aí embaixo.",
      imagem: { id: "img1", titulo: "cortado" },
    }));
    await whats.receber(msgDono("manda a foto do pai"));
    confere("legenda sem armario nem titulo cortado",
      enviadas.length === 1 &&
      enviadas[0].caption === "Tá aí, pai 📸" &&
      !/arm[aá]rio|Ande|Meste/i.test(enviadas[0].caption));
  }

  console.log("\n" + passou + "/" + total);
  process.exit(passou === total ? 0 : 1);
})();
