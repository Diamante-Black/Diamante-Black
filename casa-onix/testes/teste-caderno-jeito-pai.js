// Caderno entende o jeito do pai: sabe/soube, oq/o que, vc/voce.
const assert = require("assert");
const duvidas = require("../lib/duvidas");
(async () => {
  const a = {};
  await duvidas.anotar(a, "manda a tabela de planetas");
  const diz = (q) => duvidas.comando(a, q,
    async () => ({ resposta: "ainda nao sei" }));
  for (const q of ["Oq vc não sabe hoje", "o que você não soube hoje?",
    "oq vc nao sabe", "o que nao soube", "filho, oq vc nao sabe hoje?",
    "me diz oq vc nao sabe", "quais perguntas vc nao soube responder",
    "manda o caderno", "mostra caderno de duvidas", "oq ficou no caderno",
    "quais sao as duvidas"]) {
    const r = await diz(q);
    assert.match(r || "", /planetas/, q);
  }
  for (const q of ["testa o caderno", "testar caderno", "testa ai as duvidas",
    "tenta de novo o caderno"]) {
    const r = await diz(q);
    assert.match(r || "", /Ainda não sei/, q);
  }
  // Conversa normal nao e roubada pelo caderno.
  for (const q of ["o que vc nao sabe sobre bolo", "oq vc sabe hoje",
    "limpa o caderno de desenho", "testa o bolo", "manda a tabela"]) {
    assert.equal(await diz(q), null, q);
  }
  for (const q of ["limpa o caderno", "apaga as duvidas", "zera caderno ai"]) {
    await duvidas.anotar(a, "manda a tabela de planetas");
    assert.equal(await diz(q), "Caderno limpo, pai.", q);
    assert.equal((await duvidas.listar(a)).length, 0, q);
  }
  console.log("OK caderno do jeito do pai");
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
