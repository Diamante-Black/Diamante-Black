// Prova casca de banana 2026-12-30: pai pediu no
// WhatsApp "Mim manda oq vc tem no seu historico ai !"
// e nao veio resposta (deploy reiniciando na hora).
// Pedido de historico do jeito dele responde resumo
// curto so pro dono; texto do dono nunca cai em
// "propria/protocolo ignorada"; protocolo de verdade e
// grupo seguem ignorados. Motor falso, numero inventado.
delete process.env.MONGODB_URI;
delete process.env.CASA_TURQUESA_URL;
delete process.env.DIAMANTE_BLACK_KEY;
const { Armario } = require("../lib/armario");
const { responderWhatsAppRapido, ehPedidoHistorico } =
  require("../lib/chat");
const { WhatsAppDiamante } = require("../lib/whatsapp");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}
const DONO = "5571900000001";
const COMUM = "5571900000003";

(async () => {
  confere("frase do pai e pedido de historico",
    ehPedidoHistorico(
      "Mim manda oq vc tem no seu histórico aí !") === true &&
    ehPedidoHistorico("manda seu historico") === true &&
    ehPedidoHistorico("o que a gente conversou") === true &&
    ehPedidoHistorico("quem e teu pai") === false &&
    ehPedidoHistorico("quantos livros vc tem") === false);

  const armario = new Armario();
  const vazio = await responderWhatsAppRapido(armario,
    "Mim manda oq vc tem no seu histórico aí !", "so_pai",
    { canal: "whatsapp", onde: "privado", quem: "dono" });
  confere("historico vazio: honesto, sem inventar",
    /vazio/.test(vazio.resposta) &&
    vazio.origem_resposta === "historico_resumo");

  await armario.registrarTrocaChat({
    pergunta: "quantos livros no seu armario vc tem?",
    resposta: "Quatro livros, pai.", nivel: "so_pai",
    origem: "teste",
  });
  await armario.registrarTrocaChat({
    pergunta: "manda um video de vc?",
    resposta: "Sou eu, pai.", nivel: "so_pai",
    origem: "teste",
  });
  const resumo = await responderWhatsAppRapido(armario,
    "o que vc tem no seu historico", "so_pai",
    { canal: "whatsapp", onde: "privado", quem: "dono" });
  confere("resumo curto: quantas trocas e assuntos, sem cru gigante",
    /troca\(s\) guardada\(s\)/.test(resumo.resposta) &&
    resumo.resposta.includes("quantos livros") &&
    resumo.resposta.includes("manda um video") &&
    resumo.resposta.length < 700 &&
    !resumo.resposta.includes(DONO));
  const outroNivel = await responderWhatsAppRapido(armario,
    "manda seu historico", "familia");
  confere("historico do pai nao vaza pra outro nivel",
    !/quantos livros/.test(outroNivel.resposta) &&
    !outroNivel.resposta.includes("quantos livros"));

  // WhatsApp com motor falso: dono, protocolo, grupo.
  const whats = new WhatsAppDiamante(armario,
    (texto, nivel, contexto) =>
      responderWhatsAppRapido(armario, texto, nivel, contexto),
    { motorFalso: true, esperaMs: 0,
      esperaSequenciaMs: 0 });
  await whats.salvarConfig({
    numero_bot: "5571900000002", numero_dono: DONO });
  const enviadas = [];
  whats.sock = {
    async sendMessage(para, conteudo) {
      enviadas.push({ para, texto: conteudo.text || "" });
      return { key: { id: "nossa-" + enviadas.length } };
    },
  };
  const evento = (remetente, texto, extra = {}) => ({
    type: extra.type || "notify",
    messages: [{ key: { remoteJid: remetente,
      fromMe: !!extra.fromMe, id: extra.id,
      participant: extra.participant },
      messageTimestamp: extra.carimbo,
      message: extra.message ||
        { conversation: texto } }],
  });

  await whats.receber(evento(DONO + "@s.whatsapp.net",
    "Mim manda oq vc tem no seu histórico aí !",
    { id: "dono-historico-1" }));
  confere("dono pedindo historico no privado recebe resumo",
    enviadas.length === 1 &&
    /troca\(s\) guardada\(s\)/.test(enviadas[0].texto));

  // Eco da nossa propria resposta (fromMe, id nosso):
  // ignorado sem loop, log claro.
  await whats.receber(evento(DONO + "@s.whatsapp.net",
    enviadas[0].texto, { fromMe: true, id: "nossa-1" }));
  confere("eco da nossa resposta: ignorado sem loop",
    enviadas.length === 1 &&
    whats.logs.join("\n").includes("resposta nossa"));

  // Protocolo de verdade (sem texto do dono): ignorado.
  await whats.receber(evento(DONO + "@s.whatsapp.net", "",
    { fromMe: true, id: "proto-1",
      message: { protocolMessage: { type: 0 } } }));
  confere("protocolo sem texto: ignorado sem loop, log claro",
    enviadas.length === 1 &&
    whats.logs.join("\n")
      .includes("propria (protocolo), ignorada sem loop"));

  // Texto do dono pelo outro aparelho (fromMe, nao saiu
  // daqui): nunca "propria ignorada", responde.
  await whats.receber(evento(DONO + "@s.whatsapp.net",
    "manda seu historico", { fromMe: true, id: "pai-outro-1" }));
  confere("texto do dono pelo outro aparelho responde",
    enviadas.length === 2 &&
    /troca\(s\) guardada\(s\)/.test(enviadas[1].texto) &&
    whats.logs.join("\n")
      .includes("texto do dono pelo outro aparelho"));

  // Sincronizada recente pos-reinicio responde; antiga nao.
  const agoraSeg = Math.floor(Date.now() / 1000);
  await whats.receber(evento(DONO + "@s.whatsapp.net",
    "o que a gente conversou",
    { id: "sync-recente-1", type: "append",
      carimbo: agoraSeg - 60 }));
  confere("sincronizada recente do dono responde",
    enviadas.length === 3);
  await whats.receber(evento(DONO + "@s.whatsapp.net",
    "o que a gente conversou",
    { id: "sync-antiga-1", type: "append",
      carimbo: agoraSeg - 3600 }));
  confere("sincronizada antiga: sem resposta atrasada",
    enviadas.length === 3 &&
    whats.logs.join("\n").includes("sincronizada antiga"));

  // Grupo continua sem resposta nesta fase.
  await whats.receber(evento("12345@g.us",
    "manda seu historico",
    { id: "grupo-1", participant: DONO + "@s.whatsapp.net" }));
  await whats.receber(evento(COMUM + "@s.whatsapp.net",
    "manda seu historico", { id: "comum-1" }));
  confere("grupo sem resposta, comum privado responde",
    enviadas.length === 4 &&
    whats.logs.join("\n")
      .includes("grupo do dono (texto), sem resposta"));

  console.log("\n" + passou + "/" + total + " provas");
  process.exit(passou === total ? 0 : 1);
})().catch((erro) => {
  console.error("FALHOU geral:", erro.message);
  process.exit(1);
});
