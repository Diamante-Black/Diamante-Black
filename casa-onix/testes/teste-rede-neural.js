// Rede neural do Claude: treina com dados falsos (sem
// Gemini, sem Mongo de verdade) e ordena parentes.
const assert = require("assert");
const rede = require("../lib/rede.js");

let passou = 0;
const ok = (nome, cond) => {
  assert(cond, nome); passou++; console.log("ok -", nome);
};

// vetor falso tipo Gemini: 768 numeros, assinatura do titulo
function vetorFalso(titulo, semente) {
  const v = new Float32Array(768);
  let h = 0;
  for (const c of titulo) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  for (let i = 0; i < 768; i++) {
    const base = Math.sin(h + i * 0.7) * 0.05;
    v[i] = base + Math.sin(semente * 13 + i) * 0.002;
  }
  return Buffer.from(v.buffer);
}

function armarioFalso(docs) {
  const guardado = {};
  return {
    db: true,
    guardado,
    col(nome) {
      if (nome === "pedacos") return {
        find: () => ({ limit: () => ({ toArray: async () => docs }) }),
      };
      return {
        findOne: async () => guardado.rede || null,
        replaceOne: async (filtro, doc) => { guardado.rede = doc; },
      };
    },
  };
}

(async () => {
  const docs = [];
  for (let t = 0; t < 10; t++)
    for (let p = 0; p < 6; p++)
      docs.push({ _id: t + "-" + p, titulo: "Livro " + t,
        vetor: vetorFalso("Livro " + t, p) });
  const armario = armarioFalso(docs);

  const r = await rede.treinar(armario, { epocas: 3, porEpoca: 1500 });
  ok("treinou e guardou pesos", armario.guardado.rede && r.pedacos === 60);
  ok("acerto na prova >= 0.75", r.acerto >= 0.75);

  const deNovo = await rede.treinar(armario);
  ok("sem pedaco novo nao retreina", deNovo.ja_treinada === true);

  const base = docs[0];
  const candidatos = docs.slice(1);
  const parentes = await rede.relacionados(armario, base, candidatos, 3);
  ok("parentes sao do mesmo titulo",
    parentes.length === 3 &&
    parentes.every((x) => x.pedaco.titulo === "Livro 0"));
  ok("nota do parente alta", parentes[0].nota >= 0.8);

  const fraco = armarioFalso(docs);
  fraco.guardado.rede = { acerto: 0.5, camadas: [] };
  ok("rede fraca nao opina",
    (await rede.relacionados(fraco, base, candidatos)).length === 0);

  const rag = require("../lib/rag.js");
  ok("rag carrega com a rede junto", typeof rag.responder === "function");

  console.log(passou + " testes da rede neural verdes");
})().catch((e) => { console.error("FALHOU:", e.message); process.exit(1); });
