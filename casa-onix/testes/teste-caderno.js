delete process.env.MONGODB_URI;
delete process.env.CASA_TURQUESA_URL;
delete process.env.DIAMANTE_BLACK_KEY;
delete process.env.GEMINI_API_KEY;
delete process.env.GEMINI_API_KEY_1;
delete process.env.GEMINI_API_KEY_2;
const assert = require("assert");
const { Armario } = require("../lib/armario");
const chat = require("../lib/chat");
const rag = require("../lib/rag");
const tabela = "💚 Coração verde\n💙 Coração azul\n🔥 Fogo\n😂 Riso\n🙏 Obrigado\n";
(async () => {
  const a = new Armario(); await a.ligar();
  for (const titulo of ["Tabela de emojis do Diamante Black.txt",
    "Guia de Emojis e Significados.pdf"])
    await a.alimentar({ titulo, texto: tabela + titulo, nivel: "so_pai" });
  const diz = (q) => chat.responderWhatsAppRapido(a, q, "so_pai");
  let r = await diz("Filho manda a tabela de emoji toda !");
  assert.match(r.resposta, /Achei mais de um/);
  r = await diz('[citando: "Achei mais de um, pai. Qual deles?\n\n1. Tabela"] Aí filho tabela 2');
  assert.equal(a.regras.length, 0, "escolha nao vira ensino");
  assert.match(r.resposta, /💚 Coração verde/);
  assert.equal(rag.numeroEscolha("3 filho"), 3);
  r = await diz("Quero a tabela guia de emojis e significados manda aí");
  assert.doesNotMatch(r.resposta, /Achei mais de um/);
  assert.match(r.resposta, /Guia de Emojis/);
  r = await diz("manda a tabela de planetas");
  r = await diz("o que você não soube hoje?");
  assert.match(r.resposta, /planetas/);
  r = await diz("testa o caderno");
  assert.match(r.resposta, /Ainda não sei/);
  await diz("aprende: o bolo leva três ovos");
  r = await diz("apaga o último ensino");
  assert.equal(a.regras.length, 0);
  console.log("OK caderno e consertos");
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
