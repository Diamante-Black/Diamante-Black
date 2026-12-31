// Rede neural de verdade: 768 -> 256 -> 64 -> 1 (213 mil pesos).
// Aprende quais pedacos sao do mesmo assunto (mesmo titulo).
// Treina no Node; o MongoDB guarda os pesos. Nao gasta cota Gemini.
const DIM = 768, CAMADAS = [DIM, 256, 64, 1];

const vetor = (d) => {
  const b = Buffer.isBuffer(d) ? d : d.buffer;
  return new Float32Array(new Uint8Array(b).slice().buffer);
};
const sigmoide = (z) => 1 / (1 + Math.exp(-z));
const sorteia = (l) => l[Math.floor(Math.random() * l.length)];
const respiro = () => new Promise((r) => setImmediate(r));

function novaRede() {
  return CAMADAS.slice(1).map((saida, k) => {
    const ent = CAMADAS[k], esc = Math.sqrt(2 / ent);
    return { w: Float32Array.from({ length: ent * saida },
      () => (Math.random() * 2 - 1) * esc), b: new Float32Array(saida) };
  });
}
function frente(rede, a, b) {
  const x = new Float32Array(DIM);
  for (let i = 0; i < DIM; i++) x[i] = a[i] * b[i] * DIM;
  const at = [x];
  rede.forEach((c, k) => {
    const e = at[k], s = new Float32Array(c.b.length);
    for (let j = 0; j < s.length; j++) {
      let z = c.b[j];
      for (let i = 0, p = j * e.length; i < e.length; i++) z += c.w[p + i] * e[i];
      s[j] = k === rede.length - 1 ? sigmoide(z) : Math.max(0, z);
    }
    at.push(s);
  });
  return at;
}
function atras(rede, grad, at, alvo) {
  let delta = Float32Array.of(at[at.length - 1][0] - alvo);
  for (let k = rede.length - 1; k >= 0; k--) {
    const e = at[k], ant = new Float32Array(e.length);
    for (let j = 0; j < delta.length; j++) {
      const d = delta[j];
      if (!d) continue;
      grad[k].b[j] += d;
      for (let i = 0, p = j * e.length; i < e.length; i++) {
        grad[k].w[p + i] += d * e[i];
        ant[i] += d * rede[k].w[p + i];
      }
    }
    if (k) for (let i = 0; i < ant.length; i++) if (e[i] <= 0) ant[i] = 0;
    delta = ant;
  }
}
const zeros = (rede) => rede.map((c) => ({
  w: new Float32Array(c.w.length), b: new Float32Array(c.b.length) }));
function adam(rede, g, m, v, t, n) {
  const taxa = 0.0005 * Math.sqrt(1 - 0.999 ** t) / (1 - 0.9 ** t);
  rede.forEach((c, k) => {
    for (const nome of ["w", "b"]) {
      const p = c[nome], gr = g[k][nome], mm = m[k][nome], vv = v[k][nome];
      for (let i = 0; i < p.length; i++) {
        const d = gr[i] / n;
        mm[i] = 0.9 * mm[i] + 0.1 * d;
        vv[i] = 0.999 * vv[i] + 0.001 * d * d;
        p[i] -= taxa * mm[i] / (Math.sqrt(vv[i]) + 1e-8);
        gr[i] = 0;
      }
    }
  });
}
// Metade dos pares e do mesmo titulo, metade de titulos diferentes
function pares(grupos, todos, quantos) {
  const bons = grupos.filter((g) => g.length > 1);
  return Array.from({ length: quantos }, (_, n) => {
    if (n % 2 === 0) {
      const g = sorteia(bons), a = sorteia(g);
      let b = a;
      while (b === a) b = sorteia(g);
      return [a.v, b.v, 1];
    }
    const a = sorteia(todos);
    let b = a;
    while (b.titulo === a.titulo) b = sorteia(todos);
    return [a.v, b.v, 0];
  });
}

let treinando = false;
async function treinar(armario, { epocas = 6, porEpoca = 4000 } = {}) {
  if (treinando) return { ja_estava: true };
  treinando = true;
  try {
    const docs = await armario.col("pedacos")
      .find({ vetor: { $type: "binData" } },
        { projection: { titulo: 1, vetor: 1 } }).limit(5000).toArray();
    const salva = await armario.col("rede").findOne({ _id: "parentesco" });
    if (salva && salva.pedacos === docs.length) // nada novo: nao retreina
      return { acerto: salva.acerto, pedacos: docs.length, ja_treinada: true };
    const mapa = new Map();
    for (const d of docs) {
      const item = { titulo: String(d.titulo), v: vetor(d.vetor) };
      if (!mapa.has(item.titulo)) mapa.set(item.titulo, []);
      mapa.get(item.titulo).push(item);
    }
    // 1 de cada 5 titulos fica fora do treino, so pra prova
    const treino = [], prova = [];
    [...mapa.values()].sort(() => Math.random() - 0.5)
      .forEach((g, i) => (i % 5 === 0 ? prova : treino).push(g));
    const serve = (gs) => gs.length > 1 && gs.some((g) => g.length > 1);
    if (!serve(treino) || !serve(prova))
      return { erro: "poucos titulos com 2+ pedacos pra treinar" };
    const rede = novaRede(), g = zeros(rede), m = zeros(rede), v = zeros(rede);
    const exame = pares(prova, prova.flat(), 1000);
    let t = 0;
    for (let ep = 0; ep < epocas; ep++) {
      const lista = pares(treino, treino.flat(), porEpoca)
        .sort(() => Math.random() - 0.5);
      for (let ini = 0; ini < lista.length; ini += 32) {
        const lote = lista.slice(ini, ini + 32);
        for (const [a, b, alvo] of lote) atras(rede, g, frente(rede, a, b), alvo);
        adam(rede, g, m, v, ++t, lote.length);
        await respiro(); // deixa o chat responder durante o treino
      }
    }
    let certas = 0;
    for (const [a, b, alvo] of exame)
      if ((frente(rede, a, b)[3][0] > 0.5 ? 1 : 0) === alvo) certas++;
    const acerto = certas / exame.length;
    const bin = (f) => Buffer.from(f.buffer);
    await armario.col("rede").replaceOne({ _id: "parentesco" },
      { _id: "parentesco", acerto, pedacos: docs.length, quando: new Date(),
        camadas: rede.map((c) => ({ w: bin(c.w), b: bin(c.b) })) },
      { upsert: true });
    return { acerto, pedacos: docs.length };
  } finally {
    treinando = false;
  }
}
// Ordena candidatos pelo parentesco com um pedaco. Passe so
// candidatos que quem perguntou tem permissao de ver.
async function relacionados(armario, pedaco, candidatos, n = 5) {
  const doc = await armario.col("rede").findOne({ _id: "parentesco" });
  if (!doc || doc.acerto < 0.75) return []; // rede fraca nao opina
  const rede = doc.camadas.map((c) => ({ w: vetor(c.w), b: vetor(c.b) }));
  const base = vetor(pedaco.vetor);
  return candidatos.filter((c) => c.vetor && String(c._id) !== String(pedaco._id))
    .map((c) => ({ pedaco: c, nota: frente(rede, base, vetor(c.vetor))[3][0] }))
    .sort((x, y) => y.nota - x.nota).slice(0, n);
}
module.exports = { treinar, relacionados };
