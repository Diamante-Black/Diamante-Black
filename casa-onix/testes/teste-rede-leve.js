const assert = require("assert");
const rede = require("../lib/rede");
let baixou = 0, total = 2095;
rede.treinar = async () => { baixou++; return { treinou: true }; };
require("../lib/rede-leve");
const armario = { db: true, col: (nome) => ({
  findOne: async () => ({ acerto: 0.66, pedacos: 2095 }),
  countDocuments: async () => total,
}) };
(async () => {
  assert.equal((await rede.treinar(armario)).ja_treinada, true);
  assert.equal(baixou, 0, "sem novo: nao baixa");
  total = 2096;
  await rede.treinar(armario);
  assert.equal(baixou, 1, "com novo: treina");
  console.log("OK rede leve");
})().catch((e) => { console.error(e.message); process.exit(1); });
