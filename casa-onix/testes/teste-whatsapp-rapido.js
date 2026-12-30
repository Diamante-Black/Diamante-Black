// Prova velocidade WhatsApp (2026-12-30, ordem do pai):
// caminho rapido com cerebro falso, medindo etapas e
// tetos de contexto/historico, sem parear numero real.
process.env.CASA_TURQUESA_URL = "http://casa-falsa.local";
process.env.DIAMANTE_BLACK_KEY = "chave-de-teste-rapido";
const { responderWhatsAppRapido } = require("../lib/chat");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

let corpoCasa = null;
global.fetch = async (url, opcoes) => {
  corpoCasa = JSON.parse(opcoes.body);
  await espera(30);
  return {
    ok: true, status: 200,
    text: async () => JSON.stringify({
      ok: true, resposta: "Resposta do cerebro falso, pai.",
      cerebro: "falso", pedacos_usados: 0,
      busca_conjunta: false, pesquisa: null,
    }),
  };
};

let buscas = 0, registros = 0;
const armarioFalso = {
  async buscarInteiro(pergunta, nivel, limite) {
    buscas++;
    await espera(60);
    return { achados: Array.from({ length: 6 }, (_, i) => ({
      titulo: "Livro " + i, trecho: "x".repeat(1500),
      ordem: i, nivel: "so_pai",
    })).slice(0, limite), regras: [] };
  },
  async historicoChat() {
    await espera(60);
    return Array.from({ length: 12 }, (_, i) => ({
      pergunta: "p".repeat(500) + i,
      resposta: "r".repeat(500) + i,
    }));
  },
  async registrarTrocaChat() {
    await espera(80);
    registros++;
    return { guardada: true, total: 20 };
  },
};

(async () => {
  const inicio = Date.now();
  const r = await responderWhatsAppRapido(
    armarioFalso, "o que o livro fala do Raskolnikov?", "so_pai");
  const duracao = Date.now() - inicio;
  confere("responde pelo cerebro falso",
    r.resposta.includes("cerebro falso"));
  confere("contexto enxuto: ate 3 trechos de 600",
    corpoCasa.contexto_onix.length <= 3 &&
    corpoCasa.contexto_onix.every((t) => t.trecho.length <= 600));
  confere("historico enxuto: ate 4 trocas cortadas",
    corpoCasa.historico.length <= 4 &&
    corpoCasa.historico.every((h) =>
      h.pergunta.length <= 300 && h.resposta.length <= 300));
  confere("busca e historico em paralelo (60+60 nao soma)",
    r.tempos.busca_ms < 110);
  confere("registro em segundo plano nao segura resposta",
    duracao < 170 && registros === 0);
  confere("tempos por etapa presentes",
    typeof r.tempos.busca_ms === "number" &&
    typeof r.tempos.cerebro_ms === "number" &&
    r.tempos.caminho === "rapido");
  await espera(120);
  confere("registro em segundo plano guarda depois",
    registros === 1);

  const antes = buscas;
  const r2 = await responderWhatsAppRapido(
    armarioFalso, "Diamante Black, quem é teu pai?", "so_pai");
  confere("identidade nao varre o armario",
    buscas === antes && r2.resposta.includes("cerebro falso"));

  // Contexto de canal: privado do dono, mesmo em
  // terceira pessoa, ele sabe que quem fala e o pai.
  const r3 = await responderWhatsAppRapido(
    armarioFalso,
    "ele acabou de botar vc no whatsapp vc tem que ter mas respeito",
    "so_pai",
    { canal: "whatsapp", onde: "privado", quem: "dono" });
  confere("contexto de canal vai pro cerebro sem numero",
    corpoCasa.mensagem.includes(
      "[contexto: WhatsApp privado, quem fala e o pai, " +
      "dono e mestre, nivel so-pai]") &&
    corpoCasa.mensagem.includes("ele acabou de botar") &&
    !/\d{10,}/.test(corpoCasa.mensagem) &&
    r3.resposta.includes("cerebro falso"));

  // Midia so quando pedida: citar e falar de amor nao
  // dispara foto sozinha, responde texto pelo cerebro.
  const r4 = await responderWhatsAppRapido(
    armarioFalso,
    '[citando: "Manda sua imagem aí"] Seu pai Te ama',
    "so_pai",
    { canal: "whatsapp", onde: "privado", quem: "dono" });
  confere("falar de pai/amor citando nao dispara foto",
    !r4.imagem && !r4.video &&
    r4.resposta.includes("cerebro falso") &&
    corpoCasa.mensagem.includes("Seu pai Te ama"));

  console.log("\n" + passou + "/" + total);
  process.exit(passou === total ? 0 : 1);
})();
