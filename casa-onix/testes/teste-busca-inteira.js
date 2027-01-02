delete process.env.MONGODB_URI;
const assert = require("assert");
const { Armario } = require("../lib/armario");
require("../lib/busca-inteira");
require("../lib/medidor-banco");
const pedacos = [];
for (let i = 1; i <= 500; i++) pedacos.push({ _id: i, ordem: i,
  titulo: "Livro", nivel: "publico",
  texto: i === 1 ? "receita de pamonha" : "outra coisa " + i });
const dados = { pedacos, regras: [] };
const col = (nome) => ({
  countDocuments: async () => dados[nome].length,
  find() {
    let r = [...dados[nome]];
    const c = { project: () => c, batchSize: () => c,
      sort(s) { if (s._id === -1) r.reverse(); return c; },
      limit(n) { r = r.slice(0, n); return c; },
      toArray: async () => r };
    return c;
  },
});
(async () => {
  const a = new Armario(); a.db = { collection: col };
  const r = await a.buscar("pamonha", "publico");
  assert.equal(r.achados.length, 1, "acha o pedaco mais antigo");
  console.log("OK busca inteira");
})().catch((e) => { console.error(e.message); process.exit(1); });
