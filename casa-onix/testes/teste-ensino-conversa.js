// Prova do ensino pela conversa (prints do pai,
// 2026-12-31 14:49-14:55): ensinou "o bolo leva tres
// ovos", corrigiu "leva quatro ovos", perguntou
// "quantos ovos vao nos bolos?" e ele enrolou. Agora
// salva de verdade, confere gravado e a proxima
// pergunta usa a correcao, no chat e no WhatsApp.
delete process.env.MONGODB_URI;
delete process.env.CASA_TURQUESA_URL;
delete process.env.DIAMANTE_BLACK_KEY;
delete process.env.GEMINI_API_KEY_1;
delete process.env.GEMINI_API_KEY_2;
const assert = require("assert");
const { Armario } = require("../lib/armario");
const { responderChat, responderWhatsAppRapido } =
  require("../lib/chat");
const ensino = require("../lib/ensino");
let ok = 0;
function confere(nome, cond) {
  assert.ok(cond, nome);
  ok++; console.log("OK  ", nome);
}
(async () => {
  // Colagem de fragmento na frase base.
  confere("fragmento cola na base",
    ensino.colarNaBase("o bolo leva três ovos",
      "leva quatro ovos") === "o bolo leva quatro ovos");
  confere("fragmento curto cola na base",
    ensino.colarNaBase("o bolo leva três ovos",
      "quatro ovos") === "o bolo leva quatro ovos");

  // Chat da casa: comando + correcao natural + pergunta.
  const a1 = new Armario(); await a1.ligar();
  let r = await responderChat(a1,
    "aprende: o bolo leva três ovos", "so_pai");
  confere("aprende: guarda e confirma conferido",
    r.ensino_guardado === true &&
    /conferido gravado/.test(r.resposta) &&
    a1.regras.length === 1);
  r = await responderChat(a1, "leva quatro ovos", "so_pai");
  confere("correcao natural salva frase inteira",
    r.ensino_guardado === true &&
    r.ensino_certo === "o bolo leva quatro ovos" &&
    a1.regras.length === 2);
  r = await responderChat(a1,
    "quantos ovos vão nos bolos?", "so_pai");
  confere("pergunta seguinte usa a correcao no chat",
    /quatro ovos/.test(r.resposta));

  // WhatsApp privado: jeito dos prints, sem comando.
  const a2 = new Armario(); await a2.ligar();
  await a2.registrarTrocaChat({
    pergunta: "Um teste pra vc agora ! o bolo leva três ovos",
    resposta: "Teste aceitado, pai!", nivel: "so_pai",
    origem: "teste" });
  r = await responderWhatsAppRapido(a2,
    "leva quatro ovos", "so_pai",
    { canal: "whatsapp", onde: "privado" });
  confere("correcao natural do print salva no WhatsApp",
    r.ensino_guardado === true &&
    r.ensino_certo === "o bolo leva quatro ovos");
  r = await responderWhatsAppRapido(a2,
    "quantos ovos vão nos bolos?", "so_pai",
    { canal: "whatsapp", onde: "privado" });
  confere("pergunta seguinte usa a correcao no WhatsApp",
    /quatro ovos/.test(r.resposta));

  // Outros comandos do jeito dele.
  const a3 = new Armario(); await a3.ligar();
  r = await responderChat(a3,
    "guarda isso: a firma abre as sete", "so_pai");
  confere("guarda isso: salva", r.ensino_guardado === true);
  r = await responderChat(a3,
    "corrige: o certo é abre as oito", "so_pai");
  confere("corrige: o certo e salva colado na base",
    r.ensino_guardado === true &&
    /oito/.test(r.ensino_certo));
  r = await responderChat(a3,
    "que horas a firma abre?", "so_pai");
  confere("pergunta usa a correcao da firma",
    /oito/.test(r.resposta));

  // Repetir ensino nao empilha regra igual.
  const antes = a3.regras.length;
  r = await responderChat(a3,
    "guarda isso: a firma abre as sete", "so_pai");
  confere("ensino repetido nao duplica regra",
    r.ensino_guardado === true && a3.regras.length === antes);

  // Conversa comum nao vira memoria sozinha.
  const a4 = new Armario(); await a4.ligar();
  await responderChat(a4, "bom dia", "so_pai");
  r = await responderChat(a4, "manda a braba", "so_pai");
  confere("papo comum nao salva regra",
    a4.regras.length === 0 && !r.ensino_guardado);

  // So o pai ensina; comum nao grava.
  r = await responderChat(a4,
    "aprende: o bolo leva dez ovos", "publico");
  confere("comum nao ensina nem grava",
    r.ensino_guardado === false && a4.regras.length === 0);

  // Segredo nao entra nem fingindo anotado.
  r = await responderChat(a4,
    "aprende: minha senha é abc123", "so_pai");
  confere("segredo nao guarda nem finge",
    r.ensino_guardado === false && a4.regras.length === 0 &&
    !/conferido gravado/.test(r.resposta));

  // Correcao so-pai nao vaza pro publico.
  const pub = await a1.buscarInteiro(
    "ovos do bolo", "publico", 3);
  confere("correcao so-pai nao vaza pro publico",
    !pub.achados.some((x) => /quatro ovos/.test(x.trecho)));

  console.log("ensino-conversa:", ok + "/" + ok);
  process.exit(0);
})().catch((e) => {
  console.error("FALHOU", e.message); process.exit(1);
});
