// Comum sem silencio (prova real 2026-12-31 22:13):
// esposa mandou "oi" e nao veio nada. Cerebro dormindo
// nao pode segurar o comum por minutos nem travar a
// fila; comum via LID com par responde pelo numero;
// pai intacto, sem teto novo.
delete process.env.MONGODB_URI;
const { Armario } = require("../lib/armario");
const { WhatsAppDiamante } = require("../lib/whatsapp");

let passou = 0, total = 0;
function confere(nome, cond) {
  total++;
  if (cond) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}
const DONO = "5571900000001";
const COMUM = "5571900000003";

(async () => {
  const armario = new Armario();
  const enviados = [];
  let cerebroLento = true;
  const whats = new WhatsAppDiamante(armario,
    async (texto, nivel) => {
      if (cerebroLento)
        await new Promise((r) => setTimeout(r, 400));
      return { resposta: nivel === "so_pai"
        ? "Fala, pai 💎" : "Fala aí 💎" };
    }, { tetoComumMs: 60 });
  whats.esperaMs = 0;
  whats.esperaSequenciaMs = 0;
  whats.configLocal = { numero_bot: "5571900000002",
    numero_dono: DONO };
  whats.sock = { sendMessage: async (para, msg) => {
    enviados.push({ para, msg });
    return { key: { id: "env" + enviados.length,
      remoteJid: para } };
  } };
  const manda = (jid, texto, id, extra) =>
    whats.receber({ type: "notify", messages: [{
      key: { remoteJid: jid, id, ...(extra || {}) },
      message: { conversation: texto },
      messageTimestamp: Math.floor(Date.now() / 1000),
    }] });

  // Cerebro lento: comum recebe honesto curto no teto,
  // sem ser chamado de pai, sem esperar o cerebro.
  const t0 = Date.now();
  await manda(COMUM + "@s.whatsapp.net", "Oi mor", "t1");
  confere("comum nao fica no silencio com cerebro lento",
    enviados.length === 1 &&
    Date.now() - t0 < 350 &&
    /travei|manda de novo/i.test(enviados[0].msg.text) &&
    !/\bpai\b/i.test(enviados[0].msg.text));

  // Fila anda: proxima mensagem responde normal.
  cerebroLento = false;
  await manda(COMUM + "@s.whatsapp.net",
    "Boa noite mor", "t2");
  confere("fila nao trava depois do teto",
    enviados.length === 2 &&
    /Fala aí/.test(enviados[1].msg.text));

  // Comum via LID com par numero: responde pelo numero.
  await manda("12345678901234@lid", "oi", "t3",
    { remoteJidAlt: COMUM + "@s.whatsapp.net" });
  confere("comum via LID responde pelo numero",
    enviados.length === 3 &&
    enviados[2].para === COMUM + "@s.whatsapp.net");

  // Pai sem teto novo: cerebro lento dele espera e
  // responde do jeito dele.
  cerebroLento = true;
  await manda(DONO + "@s.whatsapp.net", "oi filho", "t4");
  confere("pai intacto, sem teto novo",
    enviados.length === 4 &&
    /Fala, pai/.test(enviados[3].msg.text));

  console.log(passou + "/" + total);
  process.exit(passou === total ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
