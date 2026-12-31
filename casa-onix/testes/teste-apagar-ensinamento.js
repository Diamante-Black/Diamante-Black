// Prova do apagar ensinamento (print do pai,
// 2026-12-31 15:44): pediu "Apaga o ultimo
// ensinamento ok" e ele fingiu que apagou. Agora
// apaga de verdade das regras, confere apagado e
// mostra qual saiu, no chat e no WhatsApp.
delete process.env.MONGODB_URI;
delete process.env.CASA_TURQUESA_URL;
delete process.env.DIAMANTE_BLACK_KEY;
delete process.env.GEMINI_API_KEY_1;
delete process.env.GEMINI_API_KEY_2;
const assert = require("assert");
const { Armario } = require("../lib/armario");
const { responderChat, responderWhatsAppRapido } =
  require("../lib/chat");
let ok = 0;
function confere(nome, cond) {
  assert.ok(cond, nome);
  ok++; console.log("OK  ", nome);
}
(async () => {
  // Chat: ensina, corrige, lista, apaga o ultimo.
  const a1 = new Armario(); await a1.ligar();
  await responderChat(a1,
    "aprende: o bolo leva três ovos", "so_pai");
  await responderChat(a1, "leva quatro ovos", "so_pai");
  let r = await responderChat(a1,
    "lista os ensinamentos", "so_pai");
  confere("lista mostra os dois ensinamentos",
    r.ensinamentos === 2 &&
    /1\. o bolo leva três ovos/.test(r.resposta) &&
    /2\. o bolo leva quatro ovos/.test(r.resposta));
  r = await responderChat(a1,
    "Apaga o último ensinamento ok", "so_pai");
  confere("apaga o ultimo de verdade e mostra qual",
    r.ensino_apagado === true &&
    r.ensino_apagado_certo === "o bolo leva quatro ovos" &&
    a1.regras.length === 1 &&
    /Apagado e conferido/.test(r.resposta));
  r = await responderChat(a1,
    "Confirme que vc apagou mesmo o ensinamento o último !",
    "so_pai");
  confere("confirmar repete o que saiu, sem fingir",
    r.ensino_apagado === true &&
    /quatro ovos/.test(r.resposta));
  r = await responderChat(a1,
    "quantos ovos vão nos bolos?", "so_pai");
  confere("pergunta nao usa mais o apagado",
    /três ovos/.test(r.resposta) &&
    !/quatro ovos/.test(r.resposta));

  // WhatsApp: apaga pelo assunto, o mais novo dele.
  const a2 = new Armario(); await a2.ligar();
  await responderWhatsAppRapido(a2,
    "guarda isso: a firma abre as sete", "so_pai",
    { canal: "whatsapp", onde: "privado" });
  await responderWhatsAppRapido(a2,
    "corrige: o certo é abre as oito", "so_pai",
    { canal: "whatsapp", onde: "privado" });
  await responderWhatsAppRapido(a2,
    "aprende: o bolo leva quatro ovos", "so_pai",
    { canal: "whatsapp", onde: "privado" });
  r = await responderWhatsAppRapido(a2,
    "apaga o ensinamento da firma", "so_pai",
    { canal: "whatsapp", onde: "privado" });
  confere("apaga pelo assunto no WhatsApp",
    r.ensino_apagado === true &&
    /oito/.test(r.ensino_apagado_certo) &&
    a2.regras.length === 2);
  r = await responderWhatsAppRapido(a2,
    "o que te ensinei?", "so_pai",
    { canal: "whatsapp", onde: "privado" });
  confere("lista no WhatsApp sem o apagado",
    r.ensinamentos === 2 && !/oito/.test(r.resposta));

  // Assunto que nao existe: honesto, nada sai.
  r = await responderChat(a2,
    "apaga o ensinamento do foguete", "so_pai");
  confere("assunto inexistente nao apaga nada",
    r.ensino_apagado === false && a2.regras.length === 2 &&
    /Não achei/.test(r.resposta));

  // So o pai apaga; comum nao mexe.
  r = await responderChat(a2,
    "apaga o último ensinamento", "publico");
  confere("comum nao apaga ensinamento",
    r.ensino_apagado === false && a2.regras.length === 2);

  // Sem ensinamento: honesto, sem fingir que apagou.
  const a3 = new Armario(); await a3.ligar();
  r = await responderChat(a3,
    "apaga o último ensinamento ok", "so_pai");
  confere("sem ensinamento nao finge apagar",
    r.ensino_apagado === false &&
    /não apaguei nada/.test(r.resposta));
  r = await responderChat(a3,
    "lista os ensinamentos", "so_pai");
  confere("lista vazia honesta",
    r.ensinamentos === 0 && /Nenhum/.test(r.resposta));
  r = await responderChat(a3,
    "Confirme que vc apagou mesmo o ensinamento o último !",
    "so_pai");
  confere("confirmar sem ter apagado nao finge",
    r.ensino_apagado === false &&
    /Não apaguei nada agora/.test(r.resposta));

  // Papo comum com "apaga" nao intercepta.
  const a4 = new Armario(); await a4.ligar();
  r = await responderChat(a4,
    "apaga a luz da cozinha", "so_pai");
  confere("apaga outra coisa nao vira comando",
    !r.ensino_apagado && a4.regras.length === 0);

  console.log("apagar-ensinamento:", ok + "/" + ok);
  process.exit(0);
})().catch((e) => {
  console.error("FALHOU", e.message); process.exit(1);
});
