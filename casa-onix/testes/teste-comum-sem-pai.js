for (const k of ["MONGODB_URI", "CASA_TURQUESA_URL", "DIAMANTE_BLACK_KEY",
  "GEMINI_API_KEY", "GEMINI_API_KEY_1", "GEMINI_API_KEY_2"])
  delete process.env[k];
const assert = require("assert");
const { Armario } = require("../lib/armario");
const chat = require("../lib/chat");
const { neutralizar } = require("../lib/cliente-comum");
(async () => {
  const a = new Armario(); await a.ligar();
  await a.alimentar({ titulo: "Cardapio", texto: "Bolo 30 reais.",
    nivel: "publico" });
  for (const q of ["quantos arquivos você tem?", "quantos livros você tem?",
    "quais livros você tem?", "me diz quantos documentos você tem"]) {
    const r = await chat.responderWhatsAppRapido(a, q, "publico");
    assert.doesNotMatch(String(r.resposta), /\bpai\b/i, q);
    const s = await chat.responderChat(a, q, "publico");
    assert.doesNotMatch(String(s.resposta), /\bpai\b/i, q);
  }
  const livro = "Página 2, pai:\n\nEle disse: obrigado, pai.";
  assert.equal(neutralizar(livro), "Página 2:\n\nEle disse: obrigado, pai.");
  assert.equal(neutralizar("Pai Rico, Pai Pobre"), "Pai Rico, Pai Pobre");
  console.log("OK comum nao e chamado de pai");
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
