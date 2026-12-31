// Comando do caderno nunca entra no caderno, e o lixo
// que ja entrou ("Oq vc nao sabe hoje" anotado como
// duvida, print 16:25) sai sozinho na primeira mexida.
delete process.env.MONGODB_URI;
delete process.env.CASA_TURQUESA_URL;
delete process.env.DIAMANTE_BLACK_KEY;
delete process.env.GEMINI_API_KEY;
delete process.env.GEMINI_API_KEY_1;
delete process.env.GEMINI_API_KEY_2;
const assert = require("assert");
const duvidas = require("../lib/duvidas");
const { Armario } = require("../lib/armario");
const chat = require("../lib/chat");
(async () => {
  const a = {};
  // Lixo ja gravado + duvida de verdade.
  a.duvidasMem = [
    { chave: "oq vc nao sabe hoje", pergunta: "Oq vc não sabe hoje" },
    { chave: "manda a tabela de planetas",
      pergunta: "manda a tabela de planetas" },
  ];
  const diz = (q) => duvidas.comando(a, q,
    async () => ({ resposta: "ainda nao sei" }));
  // Listar limpa o lixo e mostra so a duvida de verdade.
  const lista = await diz("Oq vc não sabe hoje?");
  assert.match(lista, /planetas/);
  assert.doesNotMatch(lista, /não sabe hoje/);
  assert.equal((await duvidas.listar(a)).length, 1);
  // Nenhum comando entra no caderno, do jeito do pai.
  for (const q of ["Oq vc não sabe hoje", "o que você não soube hoje?",
    "oq vc nao sabe hj", "vc nao sabe oq hoje", "manda o caderno",
    "testa o caderno", "limpa o caderno", "apaga as duvidas",
    "filho, oq vc nao sabe?"]) {
    await duvidas.anotar(a, q);
    assert.equal((await duvidas.listar(a)).length, 1, q);
  }
  // Duvida de verdade continua entrando, sem duplicar.
  await duvidas.anotar(a, "qual a capital de marte");
  await duvidas.anotar(a, "qual a capital de marte");
  assert.equal((await duvidas.listar(a)).length, 2);
  // Testar nao repergunta comando nem devolve lixo.
  a.duvidasMem.push({ chave: "testa o caderno",
    pergunta: "testa o caderno" });
  const perguntadas = [];
  const r = await duvidas.comando(a, "testa o caderno",
    async (q) => { perguntadas.push(q);
      return { resposta: "ainda nao sei" }; });
  assert.ok(!perguntadas.some((q) => duvidas.ehComando(q)));
  assert.doesNotMatch(r, /testa o caderno/);
  assert.ok(!(await duvidas.listar(a))
    .some((d) => duvidas.ehComando(d.pergunta)));
  // Caminho real do WhatsApp: lixo semeado some e a
  // resposta e caderno vazio, nao a propria pergunta.
  const arm = new Armario(); await arm.ligar();
  arm.duvidasMem = [{ chave: "oq vc nao sabe hoje",
    pergunta: "Oq vc não sabe hoje" }];
  const w = await chat.responderWhatsAppRapido(
    arm, "Oq vc não sabe hoje?", "so_pai");
  assert.equal(w.resposta, "Caderno vazio, pai.");
  assert.equal((await duvidas.listar(arm)).length, 0);
  console.log("OK caderno nao anota o proprio comando");
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
