// Prova busca rapida pra armario grande (item 3,
// escolha do pai, 2026-12-31): indices no Mongo,
// pagina direta pelo indice, busca por palavra pelo
// indice de texto, busca por sentido com cache
// compacto de vetores e marcador por collStats.
// Mongo de mentira CONTANDO o que trafega: com
// 2.000+ pedacos, pergunta nova nao pode baixar a
// biblioteca inteira. Sem chave de verdade: a
// Gemini e simulada no fetch com vetor de mentira.
process.env.GEMINI_API_KEY_1 = "chave-teste-busca-rapida";
delete process.env.GEMINI_API_KEY;
delete process.env.GEMINI_API_KEY_2;
delete process.env.MONGODB_URI;
delete process.env.CASA_TURQUESA_URL;
delete process.env.DIAMANTE_BLACK_KEY;
let passou = 0, total = 0;
const confere = (n, c) => { total++; if (c) passou++;
  console.log(c ? "OK  " : "FALHOU", n); };
const { Armario } = require("../lib/armario");
const bibliotecario = require("../lib/bibliotecario");
const rag = require("../lib/rag");

// ---------- Mongo de mentira que conta trafego ----------
const contadores = { docs: 0, comTexto: 0, comVetor: 0,
  indices: [], collStats: 0, aggregateBson: 0 };
function zerarContadores() {
  contadores.docs = 0;
  contadores.comTexto = 0;
  contadores.comVetor = 0;
}
function limpo(t) {
  return String(t || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}
function casaFiltro(doc, filtro) {
  for (const [campo, cond] of Object.entries(filtro || {})) {
    if (campo === "$text") {
      const termos = limpo(cond.$search).split(/\s+/);
      const corpo = limpo(doc.titulo + " " + doc.texto);
      if (!termos.some((t) => corpo.includes(t)))
        return false;
      continue;
    }
    const valor = doc[campo];
    if (cond && typeof cond === "object" &&
        !Buffer.isBuffer(cond) && !(cond instanceof Date)) {
      if ("$in" in cond) {
        if (!cond.$in.some((v) =>
          String(v) === String(valor))) return false;
      } else if ("$exists" in cond) {
        if ((valor !== undefined) !== cond.$exists)
          return false;
      } else if ("$type" in cond) {
        if (cond.$type === "binData" &&
            !Buffer.isBuffer(valor)) return false;
        if (cond.$type === "number" &&
            typeof valor !== "number") return false;
      } else if ("$gte" in cond) {
        if (!(String(valor) >= String(cond.$gte)))
          return false;
      }
      continue;
    }
    if (String(valor) !== String(cond)) return false;
  }
  return true;
}
function projetar(doc, projecao) {
  if (!projecao) return { ...doc };
  const chaves = Object.keys(projecao);
  const exclusao = chaves.some((k) => projecao[k] === 0);
  if (exclusao) {
    const saida = { ...doc };
    for (const k of chaves)
      if (projecao[k] === 0) delete saida[k];
    return saida;
  }
  const saida = {};
  if (projecao._id !== 0 && doc._id !== undefined)
    saida._id = doc._id;
  for (const k of chaves) {
    if (k === "_id") continue;
    if (projecao[k] && typeof projecao[k] === "object")
      saida[k] = 1; // $meta textScore de mentira
    else if (doc[k] !== undefined) saida[k] = doc[k];
  }
  return saida;
}
class CursorFalso {
  constructor(docs) { this.docs = docs; this.projecao = null; }
  project(p) { this.projecao = p; return this; }
  sort(ordem) {
    const [[campo, direcao]] = Object.entries(ordem);
    if (direcao && typeof direcao === "object")
      return this; // textScore: ordem de entrada basta
    this.docs = [...this.docs].sort((a, b) => {
      const x = a[campo], y = b[campo];
      const cmp = x < y ? -1 : x > y ? 1 : 0;
      return direcao === -1 ? -cmp : cmp;
    });
    return this;
  }
  skip(n) { this.docs = this.docs.slice(n); return this; }
  limit(n) { this.docs = this.docs.slice(0, n); return this; }
  batchSize() { return this; }
  entregar() {
    const saida = this.docs.map((d) =>
      projetar(d, this.projecao));
    contadores.docs += saida.length;
    contadores.comTexto +=
      saida.filter((d) => d.texto).length;
    contadores.comVetor +=
      saida.filter((d) => d.vetor).length;
    return saida;
  }
  async toArray() { return this.entregar(); }
  async *[Symbol.asyncIterator]() {
    for (const d of this.entregar()) yield d;
  }
}
class ColecaoFalsa {
  constructor(nome, docs) { this.nome = nome; this.docs = docs; }
  async createIndex(chave, opcoes) {
    contadores.indices.push(
      { colecao: this.nome, chave, opcoes });
    return "indice";
  }
  find(filtro) {
    return new CursorFalso(
      this.docs.filter((d) => casaFiltro(d, filtro)));
  }
  async findOne(filtro) {
    const achou = this.docs.find((d) =>
      casaFiltro(d, filtro));
    if (achou) contadores.docs++;
    return achou || null;
  }
  async countDocuments(filtro) {
    return this.docs.filter((d) =>
      casaFiltro(d, filtro)).length;
  }
  aggregate(etapas) {
    const match = (etapas.find((e) => e.$match) || {}).$match;
    const grupo = (etapas.find((e) => e.$group) || {}).$group;
    const filtrados = this.docs.filter((d) =>
      casaFiltro(d, match));
    let saida = [];
    if (grupo && grupo.marcados) {
      saida = filtrados.length ? [{
        _id: null, marcados: filtrados.length,
        maior: Math.max(...filtrados.map((d) => d.pagina)),
      }] : [];
    } else if (grupo && grupo._id === "$documento_id") {
      saida = [...new Set(filtrados.map((d) =>
        d.documento_id))].map((id) => ({ _id: id }));
    } else if (grupo && grupo.bytes) {
      contadores.aggregateBson++;
      saida = [{ _id: null, n: filtrados.length,
        bytes: 12345 }];
    }
    const limite = (etapas.find((e) => e.$limit) || {}).$limit;
    if (limite) saida = saida.slice(0, limite);
    return { toArray: async () => saida };
  }
  async insertOne(doc) { this.docs.push(doc); }
  async insertMany(docs) { this.docs.push(...docs); }
  async updateOne(filtro, mudanca) {
    const doc = this.docs.find((d) =>
      casaFiltro(d, filtro));
    if (doc && mudanca.$set)
      Object.assign(doc, mudanca.$set);
    return { matchedCount: doc ? 1 : 0 };
  }
  async deleteMany(filtro) {
    const antes = this.docs.length;
    this.docs = this.docs.filter((d) =>
      !casaFiltro(d, filtro));
    return { deletedCount: antes - this.docs.length };
  }
}
function bancoFalso(colecoes) {
  return {
    collection: (nome) => {
      if (!colecoes[nome]) colecoes[nome] = [];
      return new ColecaoFalsa(nome, colecoes[nome]);
    },
    command: async (cmd) => {
      if (cmd.collStats) {
        contadores.collStats++;
        const docs = colecoes[cmd.collStats] || [];
        return { count: docs.length,
          size: docs.length * 1000 };
      }
      if (cmd.dbStats)
        return { dataSize: 1000000, indexSize: 50000 };
      return {};
    },
  };
}

// ---------- armario grande de mentira ----------
function vetorDirecao(indice, forca = 1) {
  const v = new Float32Array(768);
  v[indice] = forca;
  return Buffer.from(v.buffer);
}
(async () => {
  const documentos = [
    { id: "doc-pequeno", titulo: "O Pequeno Príncipe",
      fonte: "pequeno.pdf", nivel: "so_pai",
      etiquetas: ["livro"], casa_origem: "onix",
      data_entrada: new Date().toISOString(),
      quantidade_pedacos: 70, total_caracteres: 70000,
      total_paginas: 70, paginas_marcadas: true,
      impressao_digital: "d1", estado: "ativo", versao: 1 },
    { id: "doc-guia", titulo: "Guia de Emojis",
      fonte: "guia.pdf", nivel: "familia",
      etiquetas: ["guia"], casa_origem: "onix",
      data_entrada: new Date().toISOString(),
      quantidade_pedacos: 1, total_caracteres: 100,
      impressao_digital: "d2", estado: "ativo", versao: 1 },
  ];
  const pedacos = [];
  for (let pagina = 1; pagina <= 70; pagina++)
    pedacos.push({ _id: "p" + pagina,
      documento_id: "doc-pequeno",
      titulo: "O Pequeno Príncipe", nivel: "so_pai",
      ordem: pagina - 1, pagina,
      texto: pagina === 5
        ? "jiboias abertas engolem a presa inteira"
        : "texto comum da pagina " + pagina + " " +
          "palavra ".repeat(200),
      vetor: vetorDirecao(10) });
  // 2.000 pedacos de enchimento de outros livros.
  for (let i = 0; i < 2000; i++)
    pedacos.push({ _id: "f" + i,
      documento_id: "doc-enchimento-" + (i % 40),
      titulo: "Livro Enchimento " + (i % 40),
      nivel: "so_pai", ordem: i, pagina: null,
      texto: "conteudo qualquer numero " + i + " " +
        "enchimento ".repeat(150),
      vetor: vetorDirecao(20 + (i % 50)) });
  pedacos.push({ _id: "alvo-familia",
    documento_id: "doc-guia", titulo: "Guia de Emojis",
    nivel: "familia", ordem: 0, pagina: null,
    texto: "coracao verde significado do emoji",
    vetor: vetorDirecao(0, 0.9) });
  pedacos.push({ _id: "alvo-so-pai",
    documento_id: "doc-pequeno",
    titulo: "O Pequeno Príncipe", nivel: "so_pai",
    ordem: 999, pagina: null,
    texto: "segredo so do pai sobre emoji",
    vetor: vetorDirecao(0, 1) });

  const armario = new Armario();
  armario.db = bancoFalso({
    documentos, pedacos, imagens: [], videos: [],
    regras: [], conversas_chat: [] });
  armario.modo = "mongodb";

  // 1) Indices criados, inclusive o de texto.
  const indices = await armario.garantirIndices();
  confere("indices criados sem falha",
    indices.falhas.length === 0 && indices.prontos >= 15);
  confere("indice de texto portugues nos pedacos",
    contadores.indices.some((i) =>
      i.colecao === "pedacos" &&
      i.chave.texto === "text" &&
      i.opcoes.default_language === "portuguese"));
  confere("indice documento+pagina+ordem",
    contadores.indices.some((i) =>
      i.colecao === "pedacos" &&
      i.chave.documento_id === 1 &&
      i.chave.pagina === 1 && i.chave.ordem === 1));

  // 2) Pagina direta: resposta certa trafegando pouco.
  zerarContadores();
  const inicioPagina = Date.now();
  const rPagina = await bibliotecario.responderPagina(
    armario, "manda a pagina 5 do pequeno principe",
    "so_pai");
  const msPagina = Date.now() - inicioPagina;
  confere("pagina 5 certa pelo caminho direto",
    /jiboias abertas/.test(rPagina.resposta) &&
    /página 5 de 70/.test(rPagina.resposta));
  confere("pagina nao baixou a biblioteca (" +
      contadores.docs + " docs de " + pedacos.length + ")",
    contadores.docs < 30);
  console.log("tempo pagina direta:", msPagina, "ms");

  // 3) Busca por palavra pelo indice de texto.
  zerarContadores();
  const busca = await armario.buscarInteiro(
    "jiboias engolem presa", "so_pai", 6);
  confere("busca por palavra acha o pedaco certo",
    busca.achados.length > 0 &&
    /jiboias/.test(busca.achados[0].trecho));
  confere("candidatos poucos, nao a biblioteca (" +
      contadores.comTexto + " com texto)",
    contadores.comTexto < 100);

  // 4) Trecho de livro: inicio sem varrer o livro todo
  //    nem os outros.
  zerarContadores();
  const trechos = await bibliotecario.buscarTrechosLivro(
    armario, "primeira pagina do pequeno principe",
    "so_pai", 6);
  confere("inicio do livro certo",
    trechos.trechos.length > 0 &&
    trechos.trechos[0].ordem === 0);
  confere("inicio trafegou pouco (" +
      contadores.docs + " docs)",
    contadores.docs < 60);

  // 5) Busca por sentido: cache compacto de vetores.
  global.fetch = async () => ({ ok: true, status: 200,
    json: async () => ({ embeddings: [{
      values: Array.from({ length: 768 },
        (_, i) => i === 0 ? 1 : 0) }] }) });
  rag.limparCacheVetores();
  zerarContadores();
  const primeira = await rag.buscarPorSentido(
    armario, "emoji coracao", "so_pai", 6);
  confere("sentido: melhor e o alvo so-pai",
    primeira.length > 0 &&
    /segredo so do pai/.test(primeira[0].texto));
  confere("cache carregou sem baixar texto de todos (" +
      contadores.comTexto + " com texto)",
    contadores.comTexto <= 110);
  const estadoCache = rag.estadoCacheVetores();
  confere("cache compacto 1 byte por dimensao",
    estadoCache.pedacos === pedacos.length &&
    estadoCache.bytes === pedacos.length * 768);
  zerarContadores();
  const inicioSentido = Date.now();
  const segunda = await rag.buscarPorSentido(
    armario, "emoji coracao", "familia", 6);
  const msSentido = Date.now() - inicioSentido;
  confere("familia nao ve pedaco so-pai no sentido",
    segunda.length > 0 &&
    /coracao verde/.test(segunda[0].texto) &&
    !segunda.some((a) => /segredo/.test(a.texto)));
  confere("segunda busca nao rebaixou vetores (" +
      contadores.comVetor + " com vetor, so candidatos)",
    contadores.comVetor <= 110 &&
    contadores.comTexto <= 110);
  console.log("tempo sentido com cache:", msSentido, "ms");

  // 6) Marcador por collStats, sem somar documento
  //    por documento.
  contadores.aggregateBson = 0;
  contadores.collStats = 0;
  const uso = await armario.usoBanco(false);
  confere("marcador mesmo formato, via collStats",
    uso.modo === "mongodb" && uso.itens.length === 6 &&
    uso.itens.find((i) => i.nome === "pedacos")
      .quantidade === pedacos.length &&
    contadores.collStats === 6 &&
    contadores.aggregateBson === 0);

  console.log(passou + "/" + total);
  if (passou !== total) process.exit(1);
})().catch((erro) => {
  console.error(erro);
  process.exit(1);
});
