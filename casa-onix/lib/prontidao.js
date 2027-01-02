// Prontidao (ideia do pai): le o armario uma vez, guarda
// na memoria e junta so a gota nova. Se algo foi apagado,
// le tudo de novo. De 6 em 6 horas confere por inteiro,
// sem fazer ninguem esperar.
const { Armario, NIVEIS } = require("./armario");
const CAMPOS = { documento_id: 1, titulo: 1, texto: 1,
  nivel: 1, ordem: 1, pagina: 1 };
const VALIDADE_MS = 6 * 60 * 60 * 1000;
const copos = new WeakMap();

const ler = (a, filtro) => a.col("pedacos").find(filtro)
  .project(CAMPOS).sort({ _id: 1 }).batchSize(500).toArray();

async function atualizar(a, copo) {
  const total = await a.col("pedacos").countDocuments({});
  const [ultimo] = await a.col("pedacos").find({})
    .project({ _id: 1 }).sort({ _id: -1 }).limit(1).toArray();
  const chave = total + "|" + (ultimo ? String(ultimo._id) : "-");
  if (copo.itens && copo.chave === chave) return copo.itens;
  let itens = null;
  if (copo.itens && copo.itens.length && total > copo.itens.length) {
    const novos = await ler(a,
      { _id: { $gt: copo.itens[copo.itens.length - 1]._id } });
    if (copo.itens.length + novos.length === total)
      itens = copo.itens.concat(novos);
  }
  if (!itens) { itens = await ler(a, {}); copo.lido = Date.now(); }
  copo.itens = itens; copo.chave = chave;
  return itens;
}

function pedacosProntos(a) {
  let copo = copos.get(a);
  if (!copo) { copo = {}; copos.set(a, copo); }
  if (!copo.fazendo)
    copo.fazendo = atualizar(a, copo)
      .finally(() => { copo.fazendo = null; });
  // Conferencia completa em segundo plano.
  if (copo.itens && Date.now() - copo.lido > VALIDADE_MS) {
    copo.lido = Date.now();
    ler(a, {}).then((i) => { copo.itens = i; })
      .catch(() => {});
  }
  return copo.fazendo;
}

const varrerAntes = Armario.prototype.paraCadaPedaco;
Armario.prototype.paraCadaPedaco = async function (fn) {
  if (!this.db) return varrerAntes.call(this, fn);
  for (const p of await pedacosProntos(this)) fn({ ...p });
};

const buscarAntes = Armario.prototype.buscarInteiro;
Armario.prototype.buscarInteiro = async function (
    pergunta, nivel = "publico", limite = 6) {
  if (!this.db) return buscarAntes.call(this, pergunta, nivel, limite);
  const itens = await pedacosProntos(this);
  const regras = (await this.col("regras").find({})
    .sort({ _id: -1 }).limit(50).toArray()).reverse();
  // Mesma pontuacao de sempre, so que sobre a memoria.
  const pronto = Object.create(this, { db: { value: null },
    pedacos: { value: itens }, regras: { value: regras } });
  return buscarAntes.call(pronto, pergunta, nivel, limite);
};

// A lista de imagens baixava as imagens inteiras so pra
// mostrar a ficha.
const imagensAntes = Armario.prototype.listarImagens;
Armario.prototype.listarImagens = async function (
    nivel = "publico", limite = 50) {
  if (!this.db) return imagensAntes.call(this, nivel, limite);
  const col = (nome) => {
    const real = this.col(nome);
    return { find: (f) => real.find(f).project({ dados_base64: 0 }) };
  };
  const leve = Object.create(this, { col: { value: col } });
  return imagensAntes.call(leve, nivel, limite);
};

// Le o armario logo que o banco liga, pra primeira
// mensagem nao pagar essa leitura.
function aquecer(a) {
  const tentar = () => {
    if (!a.db) return setTimeout(tentar, 5000).unref();
    pedacosProntos(a).catch(() => {});
  };
  setTimeout(tentar, 5000).unref();
}

module.exports = { pedacosProntos, aquecer };
