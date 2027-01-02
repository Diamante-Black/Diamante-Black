// Medidor de tempos (Turquesa, 2027-01-02): so medir,
// sem mudar comportamento, so numeros sem texto.
// Dados falsos, sem rede, sem banco de verdade.
delete process.env.MONGODB_URI;
let passou = 0, total = 0;
const confere = (n, c) => { total++; if (c) passou++;
  console.log(c ? "OK  " : "FALHOU", n); };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const { criarMedidor, medirRota } =
  require("../lib/medidor-tempos");
const { WhatsAppDiamante } = require("../lib/whatsapp");

(async () => {
  // Conta fecha: outro e resto aparecem, texto nao entra.
  let relogio = 1000;
  const m = criarMedidor({ agora: () => relogio });
  m.somar("fila_ms", 37000);
  m.somar("responder_ms", 22900);
  m.somar("busca_ms", 13800);
  m.somar("cerebro_ms", 9100);
  m.somar("envio_ms", 0);
  m.marcar("so_pai", "rapido");
  relogio = 1000 + 59800;
  const fim = m.fim();
  confere("total 59,8s igual ao print do pai",
    fim.total_ms === 59800);
  confere("resto do responder separado",
    fim.resto_responder_ms === 0);
  confere("outro_ms acha o buraco nao explicado",
    fim.outro_ms === 0 && fim.fila_ms === 37000);
  confere("so rotulo fechado, sem texto livre",
    fim.nivel === "so_pai" && fim.caminho === "rapido" &&
    Object.values(fim).every((v) =>
      typeof v === "number" ||
      ["so_pai", "rapido"].includes(v)));

  // Rota da Casa: resultado igual, log so numeros.
  const linhas = [];
  const logReal = console.log;
  console.log = (t) => linhas.push(String(t));
  const r = await medirRota("buscar", "publico",
    async () => { await espera(20);
      return { achados: [{ titulo: "segredo" }] }; },
    (x) => x.achados.length);
  let erroSubiu = false;
  try {
    await medirRota("documentos", "familia",
      async () => { throw new Error("falhou"); });
  } catch { erroSubiu = true; }
  console.log = logReal;
  confere("rota devolve resultado sem mexer",
    r.achados[0].titulo === "segredo");
  confere("erro da rota sobe igual", erroSubiu);
  confere("log da rota sem texto de ninguem",
    linhas.length === 2 &&
    linhas.every((l) =>
      l.startsWith("[diamante-black][tempo-onix] ") &&
      !l.includes("segredo")) &&
    JSON.parse(linhas[0].split("] ")[1]).itens === 1 &&
    JSON.parse(linhas[1].split("] ")[1]).erro === 1);

  // WhatsApp de ponta a ponta com cerebro falso:
  // resposta sai igual e a linha de tempo sai junto.
  const DONO = "5571900000001";
  const enviados = [];
  const whats = new WhatsAppDiamante({},
    async () => { await espera(30);
      return { resposta: "Fala, pai",
        tempos: { busca_ms: 10, cerebro_ms: 15,
          caminho: "rapido" } }; }, {});
  whats.esperaMs = 0;
  whats.esperaSequenciaMs = 0;
  whats.configLocal = { numero_dono: DONO };
  whats.sock = { sendMessage: async (para, msg) => {
    enviados.push({ para, msg });
    return { key: { id: "e1", remoteJid: para } };
  } };
  const linhasWhats = [];
  console.log = (t) => linhasWhats.push(String(t));
  await whats.receber({ type: "notify", messages: [{
    key: { remoteJid: DONO + "@s.whatsapp.net", id: "m1" },
    message: { conversation: "oi filho segredo" },
    messageTimestamp: Math.floor(Date.now() / 1000),
  }] });
  console.log = logReal;
  const linha = linhasWhats.find((l) =>
    l.includes("[tempo-onix]"));
  const dados = linha
    ? JSON.parse(linha.split("] ")[1]) : {};
  confere("resposta do pai sai igual",
    enviados.length === 1 &&
    enviados[0].msg.text === "Fala, pai");
  confere("linha whatsapp com etapas somadas",
    dados.rota === "whatsapp" &&
    dados.nivel === "so_pai" &&
    dados.busca_ms === 10 && dados.cerebro_ms === 15 &&
    dados.responder_ms >= 30 &&
    dados.total_ms >= dados.responder_ms);
  confere("linha whatsapp sem texto nem numero",
    !!linha && !linha.includes("segredo") &&
    !linha.includes(DONO));

  console.log(passou + "/" + total);
  process.exit(passou === total ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
