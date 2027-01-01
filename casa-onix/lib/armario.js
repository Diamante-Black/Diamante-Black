// Armario do Onix: MongoDB novo quando MONGODB_URI existe;
// sem URI, memoria local so para teste, dito com honestidade.
const crypto = require("crypto");
const { AsyncLocalStorage } = require("async_hooks");
// Contexto da conversa (2026-12-31, comum no WhatsApp):
// pessoa e nivel viajam junto da chamada, sem misturar
// historico de um com outro nem gravar troca dobrada.
const contextoConversa = new AsyncLocalStorage();
function comContextoConversa(ctx, fn) {
  return contextoConversa.run(ctx || {}, fn);
}
function contextoAtual() { return contextoConversa.getStore() || {}; }
function entrarContextoConversa(ctx) {
  contextoConversa.enterWith(ctx || {});
}
function nivelSeguro(nivel) {
  return NIVEIS[nivel] !== undefined ? nivel : "publico";
}

const NIVEIS = { publico: 0, familia: 1, so_pai: 2 };
const SEGREDO = /(mongodb(\+srv)?:\/\/|\bapi[_-]?key\b|\btoken\s*[:=]|\bsenha\s*[:=]|\bpassword\s*[:=]|\bcookie\s*[:=]|\b(?:senha|password|token|cookie|chave|api[_-]?key)\s+(?:é|e)\s+\S*\d\S*|\bbearer\s+[a-z0-9._-]{8,})/i;

function impressao(texto) {
  return crypto.createHash("sha256").update(texto).digest("hex");
}
// "desenha-me" nao e segredo (mesmo furo do upload,
// 2026-12-30): trava so palavra inteira com contexto
// de valor, ex. "senha:" barra, "desenha-me" passa.
const SEGREDO_DE_VERDADE =
  /(mongodb(\+srv)?:\/\/|\bapi[_-]?key\b|\btoken\s*[:=]|\bsenha\s*[:=]|\bpassword\s*[:=]|\bcookie\s*[:=]|\b(?:senha|password|token|cookie|chave|api[_-]?key)\s+(?:é|e)\s+\S*\d\S*|\bbearer\s+[a-z0-9._-]{8,})/i;
function semSegredo(...partes) {
  return !partes.some((p) => p && SEGREDO_DE_VERDADE.test(String(p)));
}
function pedacosDe(texto, tamanho = 2000) {
  const saida = [];
  for (let i = 0; i < texto.length; i += tamanho) saida.push(texto.slice(i, i + tamanho));
  return saida.length ? saida : [""];
}
function palavras(texto) {
  return [...new Set(String(texto || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter((p) => p.length > 2))];
}

// Raiz simples do portugues (sem acento): plural e singular
// contam como a mesma palavra na busca.
function raiz(p) {
  if (p.length < 4) return p;
  if (/(oes|aes)$/.test(p)) return p.slice(0, -3) + "ao";
  if (/(ais|ois|uis)$/.test(p) && p.length > 4) return p.slice(0, -2) + "l";
  if (/ns$/.test(p)) return p.slice(0, -2) + "m";
  if (/(res|zes)$/.test(p) && p.length > 4) return p.slice(0, -2);
  return p.replace(/s$/, "");
}
function contarPontos(termos, texto) {
  const corpo = new Set(palavras(texto).map(raiz));
  return [...new Set(termos.map(raiz))].filter((t) => corpo.has(t)).length;
}

class Armario {
  constructor() {
    this.modo = "memoria_local_teste";
    this.documentos = [];
    this.pedacos = [];
    this.regras = [];
    this.imagens = [];
    this.db = null;
  }
  async ligar() {
    const uri = process.env.MONGODB_URI;
    if (!uri) return this.modo;
    const { MongoClient } = require("mongodb");
    const cliente = new MongoClient(uri, { maxPoolSize: 3 });
    await cliente.connect();
    this.db = cliente.db(process.env.MONGODB_DB || "diamante_black_onix");
    this.modo = "mongodb";
    return this.modo;
  }
  col(nome) { return this.db.collection(nome); }

  async alimentar({ titulo, texto, fonte, nivel, etiquetas }) {
    nivel = NIVEIS[nivel] !== undefined ? nivel : (process.env.NIVEL_PADRAO_MEMORIA || "so_pai");
    titulo = String(titulo || "sem titulo").slice(0, 120);
    fonte = String(fonte || "").slice(0, 200);
    etiquetas = (Array.isArray(etiquetas) ? etiquetas : []).slice(0, 12)
      .map((e) => String(e).slice(0, 120));
    texto = String(texto || "");
    if (!texto.trim()) return { erro: "texto vazio" };
    if (!semSegredo(titulo, fonte, etiquetas.join(" "), texto.slice(0, 4000)))
      return { erro: "segredo nao entra no armario" };
    const digital = impressao(texto);
    const existente = this.db
      ? await this.col("documentos").findOne({ impressao_digital: digital })
      : this.documentos.find((d) => d.impressao_digital === digital);
    if (existente) return { duplicado: true, documento: ficha(existente) };
    const partes = pedacosDe(texto);
    const doc = {
      id: crypto.randomUUID(), titulo, fonte, nivel, etiquetas,
      casa_origem: "onix", data_entrada: new Date().toISOString(),
      quantidade_pedacos: partes.length, total_caracteres: texto.length,
      impressao_digital: digital, estado: "ativo", versao: 1,
    };
    const regs = partes.map((trecho, ordem) => ({
      documento_id: doc.id, titulo, nivel, ordem, texto: trecho,
      casa_origem: "onix",
    }));
    if (this.db) {
      await this.col("documentos").insertOne(doc);
      for (let i = 0; i < regs.length; i += 50)
        await this.col("pedacos").insertMany(regs.slice(i, i + 50));
    } else {
      this.documentos.push(doc);
      this.pedacos.push(...regs);
    }
    return { duplicado: false, documento: ficha(doc) };
  }

  async corrigir({ errado, certo, nivel }) {
    nivel = nivelSeguro(nivel);
    errado = String(errado || "").slice(0, 1000);
    certo = String(certo || "").slice(0, 1000);
    if (!certo.trim()) return { erro: "correcao vazia" };
    if (!semSegredo(errado, certo)) return { erro: "segredo nao entra no armario" };
    // Ensino repetido nao empilha regra igual: devolve
    // a que ja esta gravada (conferida no armario).
    const existente = this.db
      ? await this.col("regras").findOne({ errado, certo, nivel })
      : this.regras.find((r) => r.errado === errado &&
          r.certo === certo && r.nivel === nivel);
    if (existente) return { regra: existente, duplicado: true };
    const regra = {
      id: crypto.randomUUID(), errado, certo, nivel,
      data: new Date().toISOString(), estado: "ativa", versao: 1,
    };
    if (this.db) await this.col("regras").insertOne(regra);
    else this.regras.push(regra);
    return { regra };
  }

  async buscar(pergunta, nivelQuemPergunta = "publico", limite = 6) {
    const teto = NIVEIS[nivelQuemPergunta] ?? 0;
    const termos = palavras(pergunta);
    let candidatos;
    if (this.db) {
      candidatos = await this.col("pedacos")
        .find({}).sort({ _id: -1 }).limit(200).toArray();
    } else {
      candidatos = this.pedacos.slice(-200);
    }
    const achados = candidatos
      .filter((p) => (NIVEIS[p.nivel] ?? 2) <= teto)
      .map((p) => {
        const pontos = contarPontos(termos, p.titulo + " " + p.texto);
        return { ...p, pontos };
      })
      .filter((p) => p.pontos > 0)
      .sort((a, b) => b.pontos - a.pontos)
      .slice(0, Math.min(limite, 10))
      .map((p) => ({
        titulo: p.titulo, trecho: p.texto.slice(0, 1200),
        nivel: p.nivel, casa_origem: "onix", ordem: p.ordem,
      }));
    let regras = this.db
      ? await this.col("regras").find({}).sort({ _id: -1 }).limit(50).toArray()
      : this.regras.slice(-50);
    regras = regras.filter((r) => (NIVEIS[r.nivel] ?? 2) <= teto)
      .map((r) => ({ errado: r.errado, certo: r.certo, nivel: r.nivel }));
    return { achados, regras };
  }

  // Item 2: arquivo grande em lotes e imagens comprimidas.
  async documentoPorImpressao(digital) {
    const doc = this.db
      ? await this.col("documentos").findOne({ impressao_digital: digital })
      : this.documentos.find((d) => d.impressao_digital === digital);
    return doc ? ficha(doc) : null;
  }
  novoDocumentoArquivo({ titulo, fonte, nivel, etiquetas, impressao_digital }) {
    return {
      id: crypto.randomUUID(), titulo: String(titulo || "sem titulo").slice(0, 120),
      fonte: String(fonte || "").slice(0, 200),
      nivel: NIVEIS[nivel] !== undefined ? nivel : "so_pai",
      etiquetas: (Array.isArray(etiquetas) ? etiquetas : []).slice(0, 12)
        .map((e) => String(e).slice(0, 120)),
      casa_origem: "onix", data_entrada: new Date().toISOString(),
      quantidade_pedacos: 0, total_caracteres: 0,
      impressao_digital, estado: "ativo", versao: 1,
    };
  }
  async guardarPedacos(doc, textos) {
    const regs = textos.map((trecho) => ({
      documento_id: doc.id, titulo: doc.titulo, nivel: doc.nivel,
      ordem: doc.quantidade_pedacos++, texto: trecho, casa_origem: "onix",
    }));
    if (this.db) {
      for (let i = 0; i < regs.length; i += 50)
        await this.col("pedacos").insertMany(regs.slice(i, i + 50));
    } else this.pedacos.push(...regs);
  }
  async registrarDocumento(doc) {
    if (this.db) await this.col("documentos").insertOne(doc);
    else this.documentos.push(doc);
    return ficha(doc);
  }
  async apagarPedacosDocumento(documentoId) {
    if (this.db) await this.col("pedacos").deleteMany({ documento_id: documentoId });
    else this.pedacos = this.pedacos.filter((p) => p.documento_id !== documentoId);
  }
  async guardarImagem(dados) {
    const existente = this.db
      ? await this.col("imagens").findOne({ impressao_digital: dados.impressao_digital })
      : this.imagens.find((i) => i.impressao_digital === dados.impressao_digital);
    if (existente) {
      // Reenvio com titulo/etiquetas novos atualiza a ficha,
      // sem duplicar a imagem nem apagar o que ja tinha.
      const novas = (Array.isArray(dados.etiquetas) ? dados.etiquetas : [])
        .map((e) => String(e).slice(0, 120));
      const etiquetas = [...new Set([...(existente.etiquetas || []), ...novas])]
        .slice(0, 12);
      const titulo = dados.titulo_dado
        ? String(dados.titulo_dado).slice(0, 120) : existente.titulo;
      if (titulo !== existente.titulo ||
          etiquetas.join() !== (existente.etiquetas || []).join()) {
        existente.titulo = titulo;
        existente.etiquetas = etiquetas;
        if (this.db) await this.col("imagens").updateOne(
          { id: existente.id }, { $set: { titulo, etiquetas } });
      }
      return { duplicado: true, imagem: fichaImagem(existente) };
    }
    const imagem = {
      id: crypto.randomUUID(), titulo: String(dados.titulo || "sem titulo").slice(0, 120),
      fonte: String(dados.fonte || "").slice(0, 200),
      nivel: NIVEIS[dados.nivel] !== undefined ? dados.nivel : "so_pai",
      etiquetas: (Array.isArray(dados.etiquetas) ? dados.etiquetas : []).slice(0, 12)
        .map((e) => String(e).slice(0, 120)),
      origem: dados.origem || "imagem_solta", pagina: dados.pagina || null,
      documento_titulo: dados.documento_titulo || null,
      tamanho_antes: dados.tamanho_antes || 0,
      tamanho_depois: dados.tamanho_depois || dados.dados.length,
      impressao_digital: dados.impressao_digital, casa_origem: "onix",
      data_entrada: new Date().toISOString(), estado: "ativo",
      dados_base64: dados.dados.toString("base64"),
    };
    if (this.db) await this.col("imagens").insertOne(imagem);
    else this.imagens.push(imagem);
    return { duplicado: false, imagem: fichaImagem(imagem) };
  }
  async listarImagens(nivelQuemPergunta = "publico", limite = 50) {
    const teto = NIVEIS[nivelQuemPergunta] ?? 0;
    const imagens = this.db
      ? await this.col("imagens").find({}).sort({ _id: -1 })
          .limit(Math.min(limite, 50)).toArray()
      : this.imagens.slice(-50).reverse();
    return imagens.filter((i) => (NIVEIS[i.nivel] ?? 2) <= teto).map(fichaImagem);
  }
  async obterImagem(id, nivelQuemPergunta = "publico") {
    const teto = NIVEIS[nivelQuemPergunta] ?? 0;
    const imagem = this.db
      ? await this.col("imagens").findOne({ id })
      : this.imagens.find((i) => i.id === id);
    if (!imagem || (NIVEIS[imagem.nivel] ?? 2) > teto) return null;
    return { ficha: fichaImagem(imagem), dados: Buffer.from(imagem.dados_base64, "base64") };
  }

  // Item 3: busca no armario inteiro, em lotes, sem carregar tudo.
  async buscarInteiro(pergunta, nivelQuemPergunta = "publico", limite = 6) {
    const teto = NIVEIS[nivelQuemPergunta] ?? 0;
    const termos = palavras(pergunta).filter((p) => ![
      "quem", "qual", "quais", "onde", "quando", "como", "sobre",
      "livro", "livros", "documento", "documentos", "voce", "tem",
    ].includes(p));
    if (!termos.length) return { achados: [], regras: [] };
    const melhores = [];
    const avaliar = (p) => {
      if ((NIVEIS[p.nivel] ?? 2) > teto) return;
      const pontos = contarPontos(termos, p.titulo + " " + p.texto);
      if (!pontos) return;
      melhores.push({
        titulo: p.titulo, trecho: p.texto.slice(0, 1200),
        nivel: p.nivel, casa_origem: "onix", ordem: p.ordem, pontos,
      });
      melhores.sort((a, b) => b.pontos - a.pontos || a.ordem - b.ordem);
      if (melhores.length > Math.min(limite, 10)) melhores.pop();
    };
    if (this.db) {
      const cursor = this.col("pedacos").find({})
        .project({ titulo: 1, texto: 1, nivel: 1, ordem: 1 })
        .batchSize(100);
      for await (const pedaco of cursor) avaliar(pedaco);
    } else {
      for (const pedaco of this.pedacos) avaliar(pedaco);
    }
    let regras = this.db
      ? await this.col("regras").find({}).sort({ _id: -1 }).limit(50).toArray()
      : this.regras.slice(-50);
    regras = regras.filter((r) => (NIVEIS[r.nivel] ?? 2) <= teto)
      .map((r) => ({ errado: r.errado, certo: r.certo, nivel: r.nivel }));
    return { achados: melhores, regras };
  }
  async documentosPorNivel(nivelQuemPergunta = "publico") {
    const teto = NIVEIS[nivelQuemPergunta] ?? 0;
    const docs = [];
    if (this.db) {
      const cursor = this.col("documentos").find({}).batchSize(100);
      for await (const doc of cursor)
        if ((NIVEIS[doc.nivel] ?? 2) <= teto) docs.push(ficha(doc));
    } else {
      for (const doc of this.documentos)
        if ((NIVEIS[doc.nivel] ?? 2) <= teto) docs.push(ficha(doc));
    }
    return docs;
  }
  async buscarImagem(pergunta, nivelQuemPergunta = "publico") {
    const teto = NIVEIS[nivelQuemPergunta] ?? 0;
    const termos = palavras(pergunta);
    let melhor = null;
    const avaliar = (i) => {
      if ((NIVEIS[i.nivel] ?? 2) > teto) return;
      const corpo = palavras([i.titulo, i.documento_titulo, i.origem, i.fonte,
        (i.etiquetas || []).join(" "),
        i.pagina === 1 ? "capa pagina 1" : "", i.descricao].join(" "));
      let pontos = termos.filter((t) => corpo.includes(t)).length;
      if (termos.includes("capa") && i.pagina === 1) pontos += 3;
      // Foto do pai 2026-12-30: se a mesma foto entrou antes
      // sem titulo (nome de arquivo) e depois com titulo dado,
      // a copia com titulo/etiqueta ganha o empate e e ela que
      // volta na tela, com o nome que o pai deu.
      if (pontos && !/\.(jpe?g|png|webp|gif|heic|heif)$/i
        .test(String(i.titulo || ""))) pontos += 2;
      if (pontos && (i.etiquetas || []).length) pontos += 1;
      if (pontos && (!melhor || pontos > melhor.pontos))
        melhor = { ...fichaImagem(i), pontos };
    };
    if (this.db) {
      const cursor = this.col("imagens").find({})
        .project({ dados_base64: 0 }).batchSize(50);
      for await (const imagem of cursor) avaliar(imagem);
    } else {
      for (const imagem of this.imagens) avaliar(imagem);
    }
    return melhor;
  }

  async listar(limite = 50) {
    const docs = this.db
      ? await this.col("documentos").find({}).sort({ _id: -1 })
          .limit(Math.min(limite, 50)).toArray()
      : this.documentos.slice(-50).reverse();
    return docs.map(ficha);
  }

  async estado() {
    if (this.db) {
      return {
        modo: this.modo,
        documentos: await this.col("documentos").countDocuments(),
        pedacos: await this.col("pedacos").countDocuments(),
        regras: await this.col("regras").countDocuments(),
        imagens: await this.col("imagens").countDocuments(),
      };
    }
    return {
      modo: this.modo, documentos: this.documentos.length,
      pedacos: this.pedacos.length, regras: this.regras.length,
      imagens: this.imagens.length,
    };
  }
}

// Ajuste Turquesa 2026-12-30: documentos filtrados por nivel no
// formato da contagem e busca com imagem_id (campo extra livre).
// Item 4 NAO liberado: quem chama rebaixa a ligacao antes daqui.
function formatoDe(d) {
  const nome = String(d.fonte || d.titulo || "");
  const achou = nome.match(/\.([a-z0-9]+)$/i);
  return achou ? achou[1].toLowerCase() : "texto";
}
Armario.prototype.documentosFiltrados = async function (
    nivelQuemPergunta = "publico") {
  // null explicito = admin sem nivel, ve todos (so a
  // rota admin passa null); sem nivel = publico.
  const docs = nivelQuemPergunta === null
    ? (await this.documentosPorNivel("so_pai")).reverse()
    : await this.documentosPorNivel(nivelQuemPergunta);
  return docs.map((d) => ({ ...d, formato: formatoDe(d) }));
};
Armario.prototype.buscarComImagem = async function (
  pergunta, nivelQuemPergunta = "publico", limite = 6) {
  const resultado = await this.buscar(pergunta, nivelQuemPergunta, limite);
  if (!resultado.achados.length) return resultado;
  const imagens = await this.listarImagens(nivelQuemPergunta, 50);
  for (const achado of resultado.achados) {
    const imagem = imagens.find((i) =>
      i.documento_titulo === achado.titulo || i.titulo === achado.titulo);
    if (imagem) achado.imagem_id = imagem.id;
  }
  return resultado;
};

function ficha(d) {
  return {
    id: d.id, titulo: d.titulo, fonte: d.fonte, nivel: d.nivel,
    etiquetas: d.etiquetas, casa_origem: d.casa_origem,
    data_entrada: d.data_entrada,
    quantidade_pedacos: d.quantidade_pedacos,
    total_caracteres: d.total_caracteres,
    impressao_digital: d.impressao_digital,
    estado: d.estado, versao: d.versao,
  };
}

function fichaImagem(i) {
  return {
    id: i.id, titulo: i.titulo, fonte: i.fonte, nivel: i.nivel,
    etiquetas: i.etiquetas, origem: i.origem, pagina: i.pagina,
    documento_titulo: i.documento_titulo, tamanho_antes: i.tamanho_antes,
    tamanho_depois: i.tamanho_depois, casa_origem: i.casa_origem,
    data_entrada: i.data_entrada, estado: i.estado,
  };
}

module.exports = { Armario, NIVEIS, nivelSeguro,
  comContextoConversa, contextoAtual,
  entrarContextoConversa };

// Historico de conversa 2026-12-30 (pedido do pai): ele quer
// que o Diamante Black lembre do que ele mesmo falou, nao so
// 2 coisas, mas 20 trocas. Colecao nova conversas_chat no
// Mongo do Onix, separada por nivel, janela das ultimas 20
// trocas por nivel. E janela de conversa, nao memoria de
// ensinamento: ao passar de 20, a troca mais antiga sai do
// historico ativo; documento, regra e livro nao sao tocados.
// Sem Mongo, memoria local do mesmo jeito honesto das outras
// colecoes. Segredo nao entra: padrao de chave/token/senha e
// redigido antes de guardar.
const TETO_TROCAS_HISTORICO = 20;
function redigirSegredoHistorico(texto) {
  // Palavra inteira (2026-12-30): "desenha-me" nao vira
  // "de[segredo removido]-me" no historico guardado.
  return String(texto || "").replace(
    /(mongodb(\+srv)?:\/\/\S+|\bapi[_-]?key\b|\btoken\b|\bsenha\b|\bpassword\b|\bcookie\b|\bbearer\b)(\s*[:=]\s*\S+|\s+(?:é|e)\s+\S+|\s+\S+)?/gi,
    "[segredo removido]");
}
function fichaTroca(t) {
  return {
    id: t.id, pergunta: t.pergunta, resposta: t.resposta,
    nivel: t.nivel, origem: t.origem, data: t.data,
    pessoa: t.pessoa || null,
  };
}
function filtroHistorico(nivel, pessoa) {
  if (pessoa === "pai")
    return { nivel, $or: [{ pessoa: "pai" },
      { pessoa: { $exists: false } }] };
  if (pessoa) return { nivel, pessoa };
  return { nivel, pessoa: { $exists: false } };
}
function trocaDaPessoa(t, nivel, pessoa) {
  if (t.nivel !== nivel) return false;
  if (pessoa === "pai") return !t.pessoa || t.pessoa === "pai";
  if (pessoa) return t.pessoa === pessoa;
  return !t.pessoa;
}
Armario.prototype.historicoChat = async function (nivel = "publico", pessoa) {
  nivel = nivelSeguro(nivel);
  pessoa = pessoa || contextoAtual().pessoa ||
    (nivel === "so_pai" ? "pai" : null);
  if (this.db) {
    const trocas = await this.col("conversas_chat")
      .find(filtroHistorico(nivel, pessoa)).sort({ _id: -1 })
      .limit(TETO_TROCAS_HISTORICO).toArray();
    return trocas.reverse().map(fichaTroca);
  }
  if (!this.conversasChat) this.conversasChat = [];
  return this.conversasChat
    .filter((t) => trocaDaPessoa(t, nivel, pessoa))
    .slice(-TETO_TROCAS_HISTORICO).map(fichaTroca);
};
Armario.prototype.registrarTrocaChat = async function (
  { pergunta, resposta, nivel, origem, pessoa }) {
  nivel = nivelSeguro(nivel);
  const ctx = contextoAtual();
  pessoa = pessoa || ctx.pessoa || null;
  // Historico limpo: durante a resposta as camadas so
  // deixam a troca pendente; quem grava e a ultima
  // camada, uma vez so, ja com filtro/etiqueta finais.
  if (ctx.segurarHistorico && !ctx.gravandoHistorico) {
    const anterior = ctx.pendenteHistorico;
    ctx.pendenteHistorico = { pergunta:
      anterior && /^\[(foto|video)\]/.test(
        String(anterior.pergunta || ""))
        ? anterior.pergunta : pergunta,
      resposta, nivel, origem, pessoa };
    return { guardada: true, pendente: true,
      total: (await this.historicoChat(nivel, pessoa)).length };
  }
  const troca = {
    id: crypto.randomUUID(),
    pergunta: redigirSegredoHistorico(pergunta).slice(0, 2000),
    resposta: redigirSegredoHistorico(resposta).slice(0, 4000),
    nivel, origem: origem || "chat",
    ...(pessoa ? { pessoa } : {}),
    data: new Date().toISOString(),
  };
  if (!troca.pergunta.trim() || !troca.resposta.trim())
    return { guardada: false,
      total: (await this.historicoChat(nivel, pessoa)).length };
  if (this.db) {
    await this.col("conversas_chat").insertOne(troca);
    const velhas = await this.col("conversas_chat")
      .find(filtroHistorico(nivel, pessoa)).sort({ _id: -1 })
      .skip(TETO_TROCAS_HISTORICO).project({ _id: 1 }).toArray();
    if (velhas.length)
      await this.col("conversas_chat")
        .deleteMany({ _id: { $in: velhas.map((v) => v._id) } });
  } else {
    if (!this.conversasChat) this.conversasChat = [];
    this.conversasChat.push(troca);
    const daPessoa = this.conversasChat
      .filter((t) => trocaDaPessoa(t, nivel, pessoa));
    if (daPessoa.length > TETO_TROCAS_HISTORICO) {
      const fora = new Set(daPessoa
        .slice(0, daPessoa.length - TETO_TROCAS_HISTORICO)
        .map((t) => t.id));
      this.conversasChat = this.conversasChat
        .filter((t) => !fora.has(t.id));
    }
  }
  return { guardada: true,
    total: (await this.historicoChat(nivel, pessoa)).length };
};
Armario.prototype.limparHistoricoChat = async function (
    nivel = "publico", pessoa) {
  nivel = nivelSeguro(nivel);
  pessoa = pessoa || contextoAtual().pessoa ||
    (nivel === "so_pai" ? "pai" : null);
  let apagadas = 0;
  if (this.db) {
    const r = await this.col("conversas_chat")
      .deleteMany(filtroHistorico(nivel, pessoa));
    apagadas = r.deletedCount || 0;
  } else {
    if (!this.conversasChat) this.conversasChat = [];
    const antes = this.conversasChat.length;
    this.conversasChat = this.conversasChat
      .filter((t) => !trocaDaPessoa(t, nivel, pessoa));
    apagadas = antes - this.conversasChat.length;
  }
  return { limpo: true, nivel, apagadas };
};

// Video 2026-12-30 (pedido do pai): video comprimido pelo
// lib/video.js (arquivo separado) guardado no Mongo com
// ficha, igual a imagem: titulo, etiquetas, nivel so-pai,
// tamanho antes/depois e duracao. Duplicado reconhecido pela
// impressao do arquivo original; reenvio com titulo/etiqueta
// novos atualiza a ficha sem duplicar.
function fichaVideo(v) {
  return {
    id: v.id, titulo: v.titulo, fonte: v.fonte, nivel: v.nivel,
    etiquetas: v.etiquetas, tamanho_antes: v.tamanho_antes,
    tamanho_depois: v.tamanho_depois,
    duracao_segundos: v.duracao_segundos,
    casa_origem: v.casa_origem, data_entrada: v.data_entrada,
    estado: v.estado,
  };
}
Armario.prototype.guardarVideo = async function (dados) {
  const existente = this.db
    ? await this.col("videos")
        .findOne({ impressao_digital: dados.impressao_digital })
    : (this.videos || []).find(
        (v) => v.impressao_digital === dados.impressao_digital);
  if (existente) {
    const novas = (Array.isArray(dados.etiquetas)
      ? dados.etiquetas : [])
      .map((e) => String(e).slice(0, 120));
    const etiquetas = [...new Set(
      [...(existente.etiquetas || []), ...novas])].slice(0, 12);
    const titulo = dados.titulo_dado
      ? String(dados.titulo_dado).slice(0, 120) : existente.titulo;
    if (titulo !== existente.titulo ||
        etiquetas.join() !== (existente.etiquetas || []).join()) {
      existente.titulo = titulo;
      existente.etiquetas = etiquetas;
      if (this.db) await this.col("videos").updateOne(
        { id: existente.id }, { $set: { titulo, etiquetas } });
    }
    return { duplicado: true, video: fichaVideo(existente) };
  }
  const video = {
    id: crypto.randomUUID(),
    titulo: String(dados.titulo || "sem titulo").slice(0, 120),
    fonte: String(dados.fonte || "").slice(0, 200),
    nivel: NIVEIS[dados.nivel] !== undefined ? dados.nivel : "so_pai",
    etiquetas: (Array.isArray(dados.etiquetas)
      ? dados.etiquetas : []).slice(0, 12)
      .map((e) => String(e).slice(0, 120)),
    tamanho_antes: dados.tamanho_antes || 0,
    tamanho_depois: dados.tamanho_depois || dados.dados.length,
    duracao_segundos: dados.duracao_segundos || null,
    impressao_digital: dados.impressao_digital,
    casa_origem: "onix", data_entrada: new Date().toISOString(),
    estado: "ativo",
    dados: dados.dados, // binario puro, sem o peso extra do base64
  };
  if (this.db) await this.col("videos").insertOne(video);
  else { if (!this.videos) this.videos = []; this.videos.push(video); }
  return { duplicado: false, video: fichaVideo(video) };
};
Armario.prototype.listarVideos = async function (
  nivelQuemPergunta = "publico", limite = 50) {
  const teto = NIVEIS[nivelQuemPergunta] ?? 0;
  const videos = this.db
    ? await this.col("videos").find({})
        .project({ dados_base64: 0, dados: 0 }).sort({ _id: -1 })
        .limit(Math.min(limite, 50)).toArray()
    : (this.videos || []).slice(-50).reverse();
  return videos.filter((v) => (NIVEIS[v.nivel] ?? 2) <= teto)
    .map(fichaVideo);
};
Armario.prototype.obterVideo = async function (
  id, nivelQuemPergunta = "publico") {
  const teto = NIVEIS[nivelQuemPergunta] ?? 0;
  const video = this.db
    ? await this.col("videos").findOne({ id })
    : (this.videos || []).find((v) => v.id === id);
  if (!video || (NIVEIS[video.nivel] ?? 2) > teto) return null;
  // Video novo vem em binario (o Mongo devolve Binary, com o
  // Buffer em .buffer); video antigo continua em base64.
  const dados = video.dados
    ? (Buffer.isBuffer(video.dados) ? video.dados : video.dados.buffer)
    : Buffer.from(video.dados_base64, "base64");
  return { ficha: fichaVideo(video), dados };
};
Armario.prototype.buscarVideo = async function (
  pergunta, nivelQuemPergunta = "publico") {
  const teto = NIVEIS[nivelQuemPergunta] ?? 0;
  const termos = palavras(pergunta).filter((p) => ![
    "manda", "cade", "mostra", "quero", "video", "videos",
    "aqui", "esse", "essa", "aquele", "aquela",
  ].includes(p));
  let melhor = null;
  const avaliar = (v) => {
    if ((NIVEIS[v.nivel] ?? 2) > teto) return;
    const corpo = palavras([v.titulo, v.fonte,
      (v.etiquetas || []).join(" "), v.descricao].join(" "));
    let pontos = termos.filter((t) => corpo.includes(t)).length;
    // Sem termo que case: so devolve se houver um video so
    // naquele nivel, sem chutar entre varios.
    if (!pontos && termos.length) return;
    if (!/\.(mp4|webm|mov|m4v)$/i.test(String(v.titulo || "")))
      pontos += 2;
    if ((v.etiquetas || []).length) pontos += 1;
    if (!melhor || pontos > melhor.pontos)
      melhor = { ...fichaVideo(v), pontos };
  };
  if (this.db) {
    const cursor = this.col("videos").find({})
      .project({ dados_base64: 0, dados: 0 }).batchSize(50);
    for await (const video of cursor) avaliar(video);
  } else {
    for (const video of (this.videos || [])) avaliar(video);
  }
  if (melhor && !termos.length) {
    const todos = await this.listarVideos(nivelQuemPergunta, 50);
    if (todos.length !== 1) return null;
  }
  return melhor;
};

// Marcador de memoria do banco (pedido do pai, 2026-12-30):
// quanto ocupa e quantos itens entraram. So leitura, nada
// apaga. Aberto sem chave e SEM titulos (decisao do pai):
// ultimos so entram com incluirUltimos (chave admin).
const COLECOES_MARCADOR = [
  ["documentos", "documentos", "data_entrada"],
  ["pedacos", "pedacos", null],
  ["imagens", "imagens", "data_entrada"],
  ["videos", "videos", "data_entrada"],
  ["regras", "regras", "data"],
  ["conversas_chat", "conversasChat", "data"],
];
// Livro x documento no marcador (pedido do pai com print,
// 2026-12-30): tabela de emojis e teste nao sao livro e
// nao podem marcar com icone de livro. Livro de verdade =
// etiqueta "livro" ou fonte PDF/EPUB; documento de regras
// sem etiqueta livro nao conta. So numero sai, sem titulo.
function ehLivroMarcador(doc) {
  const etiquetas = (Array.isArray(doc.etiquetas)
    ? doc.etiquetas : []).map((e) =>
    String(e).toLowerCase().normalize("NFD")
      .replace(/[̀-ͯ]/g, "").trim());
  if (etiquetas.includes("livro")) return true;
  const nome = String(doc.titulo || "") + " " + etiquetas.join(" ");
  if (/regras do oficial|detalhe dos projetos/.test(
    nome.toLowerCase())) return false;
  return /\.(pdf|epub)$/i.test(String(doc.fonte || ""));
}
Armario.prototype.contarLivrosMarcador = async function () {
  const fichas = this.db
    ? await this.col("documentos").find({})
        .project({ _id: 0, titulo: 1, fonte: 1, etiquetas: 1 })
        .toArray()
    : this.documentos;
  return fichas.filter(ehLivroMarcador).length;
};
Armario.prototype.usoBanco = async function (incluirUltimos) {
  const limite = (Number(process.env.MONGODB_LIMITE_MB) || 512) * 1024 * 1024;
  const semana = new Date(Date.now() - 7 * 86400000).toISOString();
  const itens = [];
  let ultimos = [];
  for (const [nome, local, campoData] of COLECOES_MARCADOR) {
    let quantidade = 0, bytes = 0, na_semana = null, recentes = [];
    if (this.db) {
      const col = this.col(nome);
      const [soma] = await col.aggregate([{ $group: {
        _id: null, n: { $sum: 1 }, bytes: { $sum: { $bsonSize: "$$ROOT" } },
      } }]).toArray();
      quantidade = soma ? soma.n : 0;
      bytes = soma ? soma.bytes : 0;
      if (campoData) {
        na_semana = await col.countDocuments({ [campoData]: { $gte: semana } });
        if (incluirUltimos && nome !== "conversas_chat" && nome !== "regras")
          recentes = await col.find({})
            .project({ _id: 0, titulo: 1, data_entrada: 1 })
            .sort({ _id: -1 }).limit(10).toArray();
      }
    } else {
      const lista = this[local] || [];
      quantidade = lista.length;
      bytes = lista.reduce((t, d) => t + Buffer.byteLength(JSON.stringify(d)), 0);
      if (campoData) {
        na_semana = lista.filter((d) => d[campoData] >= semana).length;
        if (incluirUltimos && nome !== "conversas_chat" && nome !== "regras")
          recentes = lista.slice(-10);
      }
    }
    itens.push({ nome, quantidade, bytes, na_semana });
    if (incluirUltimos) ultimos.push(...recentes.map((d) => ({
      tipo: nome, titulo: d.titulo, data: d.data_entrada })));
  }
  let usado = itens.reduce((t, i) => t + i.bytes, 0);
  if (this.db) {
    // O Atlas gratis conta os dados mais os indices.
    const s = await this.db.command({ dbStats: 1 });
    usado = s.dataSize + s.indexSize;
  }
  const saida = { modo: this.modo, usado, limite,
    porcento: Math.round(usado / limite * 1000) / 10, itens,
    livros: await this.contarLivrosMarcador() };
  if (incluirUltimos) saida.ultimos = ultimos
    .sort((a, b) => String(b.data).localeCompare(String(a.data)))
    .slice(0, 10);
  return saida;
};

// Conferencia pos-upload 2026-12-30: sucesso na tela tem
// que ser documento + pedacos gravados e contaveis no
// banco, nao so recado. Contar pedacos do documento e
// remover ficha orfa sem pedacos (duplicado errado).
Armario.prototype.contarPedacosDocumento = async function (documentoId) {
  if (this.db)
    return this.col("pedacos").countDocuments(
      { documento_id: documentoId });
  return this.pedacos.filter(
    (p) => p.documento_id === documentoId).length;
};
Armario.prototype.removerDocumento = async function (documentoId) {
  if (this.db)
    await this.col("documentos").deleteOne({ id: documentoId });
  else
    this.documentos = this.documentos.filter(
      (d) => d.id !== documentoId);
};

// Regras/projetos nunca e livro no marcador tambem
// (2026-12-30): "Tudo Sobre o Oficial e Os Projetos"
// contou como livro na contagem; aqui a trava vem
// antes da etiqueta, igual no chat. So acrescentando.
function ehLivroMarcador(doc) {
  const etiquetas = (Array.isArray(doc.etiquetas)
    ? doc.etiquetas : []).map((e) =>
    String(e).toLowerCase().normalize("NFD")
      .replace(/[̀-ͯ]/g, "").trim());
  const nome = (String(doc.titulo || "") + " " +
    String(doc.fonte || "") + " " + etiquetas.join(" "))
    .toLowerCase().normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  if (/regras|detalhe dos projetos|detalhes dos projetos|tudo sobre o oficial|oficial e os projetos/.test(nome))
    return false;
  if (etiquetas.includes("livro")) return true;
  return /\.(pdf|epub)$/i.test(String(doc.fonte || ""));
}

// Busca de conteudo de livro (reclamacao do pai,
// 2026-12-30: "nao pega nada que pedir la, nem a
// primeira pagina"): o bibliotecario precisa varrer
// os pedacos de verdade, em lotes, sem carregar o
// armario inteiro na RAM. So acrescentando: nada do
// que ja existia muda.
Armario.prototype.paraCadaPedaco = async function (fn) {
  if (this.db) {
    const cursor = this.col("pedacos").find({})
      .project({ documento_id: 1, titulo: 1, texto: 1,
        nivel: 1, ordem: 1 })
      .batchSize(100);
    for await (const pedaco of cursor) fn(pedaco);
  } else {
    for (const pedaco of this.pedacos) fn(pedaco);
  }
};

// Ponte RAG de verdade (2026-12-30, ordem do pai):
// pedaco de PDF guarda o NUMERO DA PAGINA na ficha.
// Sem isso "pagina 5" nao acha nada e o cerebro chuta
// pagina errada com cara de certa (teste do pai).
// So acrescentando: guardarPedacos antigo fica, este
// novo guarda com pagina; ficha ganha total_paginas e
// paginas_marcadas; varredura entrega a pagina junto.
Armario.prototype.guardarPedacosComPagina = async function (
    doc, itens) {
  const regs = itens.map((item) => ({
    documento_id: doc.id, titulo: doc.titulo,
    nivel: doc.nivel, ordem: doc.quantidade_pedacos++,
    texto: item.texto, pagina: item.pagina || null,
    casa_origem: "onix",
  }));
  if (this.db) {
    for (let i = 0; i < regs.length; i += 50)
      await this.col("pedacos").insertMany(regs.slice(i, i + 50));
  } else this.pedacos.push(...regs);
};
Armario.prototype.atualizarDocumento = async function (
    documentoId, campos) {
  if (this.db) {
    await this.col("documentos").updateOne(
      { id: documentoId }, { $set: campos });
  } else {
    const doc = this.documentos.find((d) => d.id === documentoId);
    if (doc) Object.assign(doc, campos);
  }
};
// Ficha com paginas (redefinicao vence, padrao da casa):
// total_paginas e paginas_marcadas viajam na ficha pra
// contagem/pagina saberem o tamanho real do livro.
function ficha(d) {
  return {
    id: d.id, titulo: d.titulo, fonte: d.fonte, nivel: d.nivel,
    etiquetas: d.etiquetas, casa_origem: d.casa_origem,
    data_entrada: d.data_entrada,
    quantidade_pedacos: d.quantidade_pedacos,
    total_caracteres: d.total_caracteres,
    total_paginas: d.total_paginas || null,
    paginas_marcadas: !!d.paginas_marcadas,
    impressao_digital: d.impressao_digital,
    estado: d.estado, versao: d.versao,
  };
}
// Varredura entregando pagina (redefinicao vence).
Armario.prototype.paraCadaPedaco = async function (fn) {
  if (this.db) {
    const cursor = this.col("pedacos").find({})
      .project({ documento_id: 1, titulo: 1, texto: 1,
        nivel: 1, ordem: 1, pagina: 1 })
      .batchSize(100);
    for await (const pedaco of cursor) fn(pedaco);
  } else {
    for (const pedaco of this.pedacos) fn(pedaco);
  }
};

// Arquivo inteiro montado dos pedacos (comparacao com
// codigo do irmao, 2026-12-30: rota /arquivo/baixar/:id
// dele, aqui sem depender do lib/rag.js que nao veio).
// Respeita nivel: quem nao alcanca, nao baixa.
Armario.prototype.textoInteiro = async function (
    documentoId, nivelQuemPergunta = "publico") {
  const teto = NIVEIS[nivelQuemPergunta] ?? 0;
  const doc = this.db
    ? await this.col("documentos").findOne({ id: documentoId })
    : this.documentos.find((d) => d.id === documentoId);
  if (!doc || (NIVEIS[doc.nivel] ?? 2) > teto) return null;
  const pedacos = this.db
    ? await this.col("pedacos")
        .find({ documento_id: documentoId })
        .sort({ ordem: 1 }).toArray()
    : this.pedacos
        .filter((p) => p.documento_id === documentoId)
        .sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  if (!pedacos.length) return null;
  return pedacos.map((p) => p.texto).join("");
};

// Pagina conferida (prova do pai, 2026-12-30): pediu
// pagina 5 e veio imagem da pagina 1543 do Dom Quixote
// com legenda inventada. Imagem de pagina pedida so
// volta se o numero marcado for EXATAMENTE o pedido;
// sem marca igual, nao entrega imagem nenhuma.
const buscarImagemOriginal = Armario.prototype.buscarImagem;
Armario.prototype.buscarImagem = async function (
    pergunta, nivelQuemPergunta = "publico") {
  const achou = limpoTexto(pergunta)
    .match(/pagina\s*(?:numero\s*)?(\d{1,5})/);
  const imagem = await buscarImagemOriginal.call(
    this, pergunta, nivelQuemPergunta);
  if (!achou || !imagem) return imagem;
  return Number(imagem.pagina) === Number(achou[1])
    ? imagem : null;
};
function limpoTexto(texto) {
  return String(texto || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

// =================================================
// Busca rapida pra armario grande (item 3 do plano,
// escolha do pai, 2026-12-31): com 50 livros a busca
// nao pode ler a biblioteca inteira a cada pergunta
// nem pesar nos 512 MB do Render gratis.
// 1) indices no Mongo criados ao ligar (uma vez; ja
//    existindo, o Mongo so confirma, nao recria);
// 2) pagina e pedaco de UM livro vao direto pelo
//    indice (documento_id + pagina/ordem), sem varrer
//    os outros livros;
// 3) busca por palavra usa indice de texto do Mongo:
//    ele entrega so os candidatos, a pontuacao exata
//    continua a mesma de antes aqui no Node;
// 4) marcador usa collStats (metadado), sem somar
//    $bsonSize documento por documento.
// So acrescentando: o que ja existia fica, estas
// versoes vencem. Indice que falhar nao derruba a
// casa: busca cai pro caminho antigo, honesto.
// =================================================
const INDICES_ARMARIO = [
  ["pedacos", { documento_id: 1, ordem: 1 }],
  ["pedacos", { documento_id: 1, pagina: 1, ordem: 1 }],
  ["pedacos", { vetor: 1, _id: -1 }],
  ["pedacos", { nivel: 1, documento_id: 1, ordem: 1 }],
  ["pedacos", { titulo: "text", texto: "text" },
    { default_language: "portuguese",
      weights: { titulo: 5, texto: 1 },
      name: "busca_texto_pedacos" }],
  ["documentos", { id: 1 }],
  ["documentos", { impressao_digital: 1 }],
  ["documentos", { nivel: 1 }],
  ["imagens", { id: 1 }],
  ["imagens", { impressao_digital: 1 }],
  ["imagens", { nivel: 1 }],
  ["videos", { id: 1 }],
  ["videos", { impressao_digital: 1 }],
  ["videos", { nivel: 1 }],
  ["regras", { nivel: 1, _id: -1 }],
  ["conversas_chat", { nivel: 1, pessoa: 1, _id: -1 }],
  ["gemini_uso", { dia: 1 }],
];
Armario.prototype.garantirIndices = async function () {
  if (!this.db) return { indices: 0, modo: this.modo };
  if (this._indicesPromessa) return this._indicesPromessa;
  this._indicesPromessa = (async () => {
    let prontos = 0;
    const falhas = [];
    for (const [colecao, chave, opcoes] of INDICES_ARMARIO) {
      try {
        await this.col(colecao).createIndex(chave, opcoes || {});
        prontos++;
      } catch (erro) {
        // Um indice falhar (ex.: texto ainda construindo)
        // nao pode derrubar a casa nem os outros indices.
        falhas.push(colecao + ": " + erro.message);
      }
    }
    this._indicesProntos = { prontos, falhas };
    if (falhas.length)
      console.log("indices do armario, falhas:", falhas.join(" | "));
    return this._indicesProntos;
  })();
  return this._indicesPromessa;
};
// Ligar de verdade ja deixa os indices prontos, sem
// travar a subida se o Mongo demorar: teto de espera
// e a criacao continua em segundo plano.
const ligarSemIndices = Armario.prototype.ligar;
Armario.prototype.ligar = async function () {
  const modo = await ligarSemIndices.call(this);
  if (this.db) {
    const teto = Number(process.env.INDICES_TETO_MS) || 15000;
    await Promise.race([
      this.garantirIndices().catch(() => {}),
      new Promise((r) => setTimeout(r, teto)),
    ]);
  }
  return modo;
};
function niveisAte(teto) {
  return Object.keys(NIVEIS).filter((n) => NIVEIS[n] <= teto);
}
// Pedacos de UM documento, direto pelo indice.
Armario.prototype.pedacosDoDocumento = async function (
    documentoId, opcoes = {}) {
  const tetoCtx = contextoAtual().nivel
    ? (NIVEIS[contextoAtual().nivel] ?? 0) : null;
  const filtraCtx = (lista) => tetoCtx === null ? lista
    : lista.filter((p) => (NIVEIS[p.nivel] ?? 2) <= tetoCtx);
  const limite = opcoes.limite || 0;
  if (this.db) {
    let cursor = this.col("pedacos")
      .find({ documento_id: documentoId })
      .project(opcoes.projecao || {
        documento_id: 1, titulo: 1, texto: 1,
        nivel: 1, ordem: 1, pagina: 1 })
      .sort({ ordem: opcoes.direcao === -1 ? -1 : 1 });
    if (opcoes.pular) cursor = cursor.skip(opcoes.pular);
    if (limite) cursor = cursor.limit(limite);
    return filtraCtx(await cursor.batchSize(200).toArray());
  }
  let lista = this.pedacos
    .filter((p) => p.documento_id === documentoId)
    .sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  if (opcoes.direcao === -1) lista = lista.reverse();
  if (opcoes.pular) lista = lista.slice(opcoes.pular);
  return filtraCtx(limite ? lista.slice(0, limite) : lista);
};
// Pagina direta: so os pedacos daquela pagina daquele
// livro, pelo indice documento_id + pagina + ordem.
Armario.prototype.pedacosDaPagina = async function (
    documentoId, pagina) {
  const tetoCtx = contextoAtual().nivel
    ? (NIVEIS[contextoAtual().nivel] ?? 0) : null;
  const filtraCtx = (lista) => tetoCtx === null ? lista
    : lista.filter((p) => (NIVEIS[p.nivel] ?? 2) <= tetoCtx);
  if (this.db)
    return filtraCtx(await this.col("pedacos")
      .find({ documento_id: documentoId, pagina })
      .project({ documento_id: 1, titulo: 1, texto: 1,
        nivel: 1, ordem: 1, pagina: 1 })
      .sort({ ordem: 1 }).batchSize(50).toArray());
  return filtraCtx(this.pedacos
    .filter((p) => p.documento_id === documentoId &&
      p.pagina === pagina)
    .sort((a, b) => (a.ordem || 0) - (b.ordem || 0)));
};
// Resumo das paginas marcadas de um livro sem trazer
// texto nenhum: quantos pedacos marcados e maior pagina.
Armario.prototype.resumoPaginasDocumento = async function (
    documentoId) {
  if (this.db) {
    const [r] = await this.col("pedacos").aggregate([
      { $match: { documento_id: documentoId,
          pagina: { $type: "number" } } },
      { $group: { _id: null, marcados: { $sum: 1 },
          maior: { $max: "$pagina" } } },
    ]).toArray();
    return { marcados: r ? r.marcados : 0,
      maiorPagina: r ? r.maior : null };
  }
  const marcados = this.pedacos.filter((p) =>
    p.documento_id === documentoId && p.pagina);
  return { marcados: marcados.length,
    maiorPagina: marcados.length
      ? Math.max(...marcados.map((p) => p.pagina)) : null };
};
// Quais documentos tem aquela pagina marcada (pra
// "pagina 5 de qualquer livro"), sem trazer texto.
Armario.prototype.documentosComPagina = async function (pagina) {
  if (this.db) {
    const linhas = await this.col("pedacos").aggregate([
      { $match: { pagina } },
      { $group: { _id: "$documento_id" } },
      { $limit: 100 },
    ]).toArray();
    return linhas.map((l) => l._id);
  }
  return [...new Set(this.pedacos
    .filter((p) => p.pagina === pagina)
    .map((p) => p.documento_id))];
};
// Candidatos por palavra pelo indice de texto do
// Mongo. Devolve null se o indice ainda nao existe
// (quem chamou cai pro caminho antigo, sem fingir).
Armario.prototype.candidatosTexto = async function (
    termos, nivelQuemPergunta, opcoes = {}) {
  if (!this.db || !termos.length) return null;
  const teto = NIVEIS[nivelQuemPergunta] ?? 0;
  const filtro = {
    $text: { $search: termos.join(" ") },
    nivel: { $in: niveisAte(teto) },
  };
  if (opcoes.documentoId) filtro.documento_id = opcoes.documentoId;
  try {
    return await this.col("pedacos").find(filtro)
      .project({ documento_id: 1, titulo: 1, texto: 1,
        nivel: 1, ordem: 1, pagina: 1,
        pontuacao_texto: { $meta: "textScore" } })
      .sort({ pontuacao_texto: { $meta: "textScore" } })
      .limit(opcoes.limite || 500).batchSize(200).toArray();
  } catch { return null; }
};
// Busca inteira rapida: indice de texto entrega os
// candidatos, pontuacao exata igual a de antes.
// Sem indice (ainda construindo) ou sem candidato,
// caminho antigo em lotes continua valendo.
const buscarInteiroVarrendo = Armario.prototype.buscarInteiro;
Armario.prototype.buscarInteiro = async function (
    pergunta, nivelQuemPergunta = "publico", limite = 6) {
  if (!this.db)
    return buscarInteiroVarrendo.call(
      this, pergunta, nivelQuemPergunta, limite);
  const teto = NIVEIS[nivelQuemPergunta] ?? 0;
  const termos = palavras(pergunta).filter((p) => ![
    "quem", "qual", "quais", "onde", "quando", "como", "sobre",
    "livro", "livros", "documento", "documentos", "voce", "tem",
  ].includes(p));
  if (!termos.length) return { achados: [], regras: [] };
  const candidatos = await this.candidatosTexto(
    [...new Set(termos.flatMap((t) => [t, raiz(t), raiz(t) + "s"]))],
    nivelQuemPergunta, { limite: 500 });
  if (!candidatos || !candidatos.length)
    return buscarInteiroVarrendo.call(
      this, pergunta, nivelQuemPergunta, limite);
  const achados = candidatos
    .filter((p) => (NIVEIS[p.nivel] ?? 2) <= teto)
    .map((p) => {
      const pontos = contarPontos(termos, p.titulo + " " + p.texto);
      return { titulo: p.titulo, trecho: p.texto.slice(0, 1200),
        nivel: p.nivel, casa_origem: "onix", ordem: p.ordem,
        pontos };
    })
    .filter((p) => p.pontos > 0)
    .sort((a, b) => b.pontos - a.pontos || a.ordem - b.ordem)
    .slice(0, Math.min(limite, 10));
  if (!achados.length)
    return buscarInteiroVarrendo.call(
      this, pergunta, nivelQuemPergunta, limite);
  let regras = await this.col("regras")
    .find({ nivel: { $in: niveisAte(teto) } })
    .sort({ _id: -1 }).limit(50).toArray();
  regras = regras.map((r) => ({
    errado: r.errado, certo: r.certo, nivel: r.nivel }));
  return { achados, regras };
};
// Documentos por nivel direto na consulta, so ficha.
const documentosPorNivelVarrendo =
  Armario.prototype.documentosPorNivel;
Armario.prototype.documentosPorNivel = async function (
    nivelQuemPergunta = "publico") {
  if (!this.db)
    return documentosPorNivelVarrendo.call(
      this, nivelQuemPergunta);
  const teto = NIVEIS[nivelQuemPergunta] ?? 0;
  const docs = await this.col("documentos")
    .find({ nivel: { $in: niveisAte(teto) } })
    .project({ _id: 0, id: 1, titulo: 1, fonte: 1, nivel: 1,
      etiquetas: 1, casa_origem: 1, data_entrada: 1,
      quantidade_pedacos: 1, total_caracteres: 1,
      total_paginas: 1, paginas_marcadas: 1,
      impressao_digital: 1, estado: 1, versao: 1 })
    .batchSize(100).toArray();
  return docs.map(ficha);
};
// Marcador rapido: collStats le metadado da colecao,
// sem somar tamanho documento por documento. Mesmo
// formato de antes; se o Atlas recusar, caminho
// antigo continua valendo.
const usoBancoSomando = Armario.prototype.usoBanco;
Armario.prototype.usoBanco = async function (incluirUltimos) {
  if (!this.db) return usoBancoSomando.call(this, incluirUltimos);
  try {
    const limite = (Number(process.env.MONGODB_LIMITE_MB) || 512) *
      1024 * 1024;
    const semana = new Date(Date.now() - 7 * 86400000)
      .toISOString();
    const itens = [];
    let ultimos = [];
    for (const [nome, , campoData] of COLECOES_MARCADOR) {
      const stats = await this.db.command({ collStats: nome });
      const item = { nome, quantidade: stats.count || 0,
        bytes: stats.size || 0, na_semana: null };
      if (campoData) {
        item.na_semana = await this.col(nome)
          .countDocuments({ [campoData]: { $gte: semana } });
        if (incluirUltimos && nome !== "conversas_chat" &&
            nome !== "regras") {
          const recentes = await this.col(nome).find({})
            .project({ _id: 0, titulo: 1, data_entrada: 1 })
            .sort({ _id: -1 }).limit(10).toArray();
          ultimos.push(...recentes.map((d) => ({
            tipo: nome, titulo: d.titulo,
            data: d.data_entrada })));
        }
      }
      itens.push(item);
    }
    const s = await this.db.command({ dbStats: 1 });
    const usado = s.dataSize + s.indexSize;
    const saida = { modo: this.modo, usado, limite,
      porcento: Math.round(usado / limite * 1000) / 10, itens,
      livros: await this.contarLivrosMarcador() };
    if (incluirUltimos) saida.ultimos = ultimos
      .sort((a, b) => String(b.data).localeCompare(String(a.data)))
      .slice(0, 10);
    return saida;
  } catch {
    return usoBancoSomando.call(this, incluirUltimos);
  }
};
// Correcoes do pai que tocam a pergunta, prontas pra entrar como
// trecho na conversa (antes ficavam guardadas e nunca eram usadas).
const VAZIAS = new Set(["que", "qual", "quais", "quem", "como", "onde",
  "quando", "sobre", "pai", "voce", "uma", "com", "para", "por", "tem",
  "nao", "sim", "meu", "seu", "teu", "isso", "esse", "essa"]);
Armario.prototype.regrasPara = async function (pergunta, nivel = "publico") {
  const teto = NIVEIS[nivel] ?? 0;
  const termos = [...new Set(palavras(pergunta)
    .filter((p) => !VAZIAS.has(p)).map(raiz))];
  if (!termos.length) return [];
  const regras = this.db
    ? await this.col("regras").find({ nivel: { $in: niveisAte(teto) } })
      .sort({ _id: -1 }).limit(50).toArray()
    : this.regras.slice(-50).reverse();
  return regras.filter((r) => (NIVEIS[r.nivel] ?? 2) <= teto)
    .filter((r) => contarPontos(termos, r.errado + " " + r.certo) >=
      Math.min(2, termos.length))
    .slice(0, 3)
    .map((r) => ({
      titulo: "Correção do pai (vale mais que qualquer outro trecho)",
      trecho: "O certo é: " + r.certo +
        (r.errado ? " (e não: " + r.errado + ")" : ""),
      nivel: r.nivel, casa_origem: "onix", ordem: 0,
    }));
};
// Ensinamentos guardados (regras), do mais antigo pro
// mais novo: o ultimo da lista e o ultimo ensinado.
Armario.prototype.listarEnsinamentos = async function (
    nivel = "publico", limite = 100) {
  const teto = NIVEIS[nivel] ?? 0;
  const regras = this.db
    ? await this.col("regras").find(
        { nivel: { $in: niveisAte(teto) } })
      .sort({ _id: -1 }).limit(limite).toArray()
    : this.regras.slice(-limite);
  return (this.db ? regras.reverse() : regras)
    .filter((r) => (NIVEIS[r.nivel] ?? 2) <= teto)
    .map((r) => ({ id: r.id, errado: r.errado,
      certo: r.certo, nivel: r.nivel, data: r.data }));
};
// Apaga um ensinamento de verdade e confere apagado
// relendo: so devolve conferido se nao existe mais.
Armario.prototype.apagarEnsinamento = async function (regra) {
  if (!regra) return { apagado: false, conferido: false };
  const filtro = regra.id ? { id: regra.id }
    : { errado: regra.errado, certo: regra.certo,
        nivel: regra.nivel };
  if (this.db) {
    const r = await this.col("regras").deleteOne(filtro);
    const sobrou = await this.col("regras").findOne(filtro);
    return { apagado: r.deletedCount > 0,
      conferido: !sobrou, regra };
  }
  const i = this.regras.findIndex((r) => regra.id
    ? r.id === regra.id
    : r.errado === regra.errado && r.certo === regra.certo &&
      r.nivel === regra.nivel);
  if (i >= 0) this.regras.splice(i, 1);
  const sobrou = regra.id
    ? this.regras.some((r) => r.id === regra.id) : false;
  return { apagado: i >= 0, conferido: i >= 0 && !sobrou,
    regra };
};
const buscarInteiroSemRegras = Armario.prototype.buscarInteiro;
Armario.prototype.buscarInteiro = async function (
    pergunta, nivel = "publico", limite = 6) {
  const r = await buscarInteiroSemRegras.call(this, pergunta, nivel, limite);
  const regras = await this.regrasPara(pergunta, nivel).catch(() => []);
  return regras.length
    ? { ...r, achados: [...regras, ...r.achados].slice(0, Math.max(limite, regras.length)) }
    : r;
};

module.exports = { ...module.exports, INDICES_ARMARIO };

// Marcador em paralelo (prova ao vivo 2026-12-31:
// collStats sozinho nao bastou, /memoria continuou
// ~2,4s porque eram 13 idas ao Atlas em fila).
// Agora as colecoes consultam juntas. Mesmo formato.
const usoBancoEmFila = Armario.prototype.usoBanco;
Armario.prototype.usoBanco = async function (incluirUltimos) {
  if (!this.db) return usoBancoEmFila.call(this, incluirUltimos);
  try {
    const limite = (Number(process.env.MONGODB_LIMITE_MB) || 512) *
      1024 * 1024;
    const semana = new Date(Date.now() - 7 * 86400000)
      .toISOString();
    const [itens, s, livros] = await Promise.all([
      Promise.all(COLECOES_MARCADOR.map(
        async ([nome, , campoData]) => {
          const [stats, naSemana, recentes] =
            await Promise.all([
              this.db.command({ collStats: nome }),
              campoData
                ? this.col(nome).countDocuments(
                    { [campoData]: { $gte: semana } })
                : Promise.resolve(null),
              incluirUltimos && campoData &&
                  nome !== "conversas_chat" &&
                  nome !== "regras"
                ? this.col(nome).find({})
                    .project({ _id: 0, titulo: 1,
                      data_entrada: 1 })
                    .sort({ _id: -1 }).limit(10).toArray()
                : Promise.resolve([]),
            ]);
          return { item: { nome,
              quantidade: stats.count || 0,
              bytes: stats.size || 0,
              na_semana: naSemana },
            ultimos: recentes.map((d) => ({
              tipo: nome, titulo: d.titulo,
              data: d.data_entrada })) };
        })),
      this.db.command({ dbStats: 1 }),
      this.contarLivrosMarcador(),
    ]);
    const usado = s.dataSize + s.indexSize;
    const saida = { modo: this.modo, usado, limite,
      porcento: Math.round(usado / limite * 1000) / 10,
      itens: itens.map((i) => i.item), livros };
    if (incluirUltimos) saida.ultimos = itens
      .flatMap((i) => i.ultimos)
      .sort((a, b) =>
        String(b.data).localeCompare(String(a.data)))
      .slice(0, 10);
    return saida;
  } catch {
    return usoBancoEmFila.call(this, incluirUltimos);
  }
};
