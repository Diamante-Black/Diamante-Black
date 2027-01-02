delete process.env.MONGODB_URI;
const assert = require("assert");
const { Armario } = require("../lib/armario");
require("../lib/prontidao");
let lidos = 0, baixouImagem = false;
const dados = { pedacos: [], regras: [], imagens: [
  { id: "i", titulo: "foto", nivel: "publico", dados_base64: "x" }] };
for (let i = 1; i <= 5; i++) dados.pedacos.push({ _id: i,
  titulo: "Livro", texto: "bolo de chocolate " + i,
  nivel: "publico", ordem: i });
const col = (nome) => ({
  countDocuments: async () => dados[nome].length,
  find(f = {}) {
    let r = dados[nome].filter((x) => !(f._id && x._id <= f._id.$gt));
    let proj = null;
    const c = {
      project(p) { proj = p; return c; },
      sort(s) { r = [...r].sort((a, b) => (a._id - b._id) * (s._id || 1));
        return c; },
      limit(n) { r = r.slice(0, n); return c; },
      batchSize() { return c; },
      async toArray() {
        if (nome === "pedacos" && proj && proj.texto) lidos += r.length;
        if (nome === "imagens" && !(proj && proj.dados_base64 === 0))
          baixouImagem = true;
        return r;
      },
    };
    return c;
  },
});
(async () => {
  const a = new Armario(); a.db = {}; a.col = col;
  await a.buscarInteiro("bolo chocolate", "publico");
  assert.equal(lidos, 5);
  const r = await a.buscarInteiro("bolo chocolate", "publico");
  assert.equal(lidos, 5, "segunda vez nao le de novo");
  assert.equal(r.achados.length, 5);
  dados.pedacos.push({ _id: 6, titulo: "Novo", texto: "torta de limao",
    nivel: "publico", ordem: 1 });
  const t = await a.buscarInteiro("torta limao", "publico");
  assert.equal(lidos, 6, "so a gota nova");
  assert.equal(t.achados[0].titulo, "Novo");
  dados.pedacos.splice(0, 1);
  let vistos = 0;
  await a.paraCadaPedaco(() => vistos++);
  assert.equal(vistos, 5, "apagado some");
  await a.listarImagens("publico");
  assert.equal(baixouImagem, false);
  console.log("OK prontidao");
})().catch((e) => { console.error(e.message); process.exit(1); });
