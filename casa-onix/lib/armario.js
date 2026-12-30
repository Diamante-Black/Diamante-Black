// Armario do Onix: MongoDB novo quando MONGODB_URI existe;
// sem URI, memoria local so para teste, dito com honestidade.
const crypto = require("crypto");

const NIVEIS = { publico: 0, familia: 1, so_pai: 2 };
const SEGREDO = /(mongodb(\+srv)?:\/\/|api[_-]?key|token|senha|password|cookie|bearer\s)/i;

function impressao(texto) {
  return crypto.createHash("sha256").update(texto).digest("hex");
}
function semSegredo(...partes) {
  return !partes.some((p) => p && SEGREDO.test(String(p)));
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

class Armario {
  constructor() {
    this.modo = "memoria_local_teste";
    this.documentos = [];
    this.pedacos = [];
    this.regras = [];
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
      .map((e) => String(e).slice(0, 40));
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
    nivel = NIVEIS[nivel] !== undefined ? nivel : "so_pai";
    errado = String(errado || "").slice(0, 1000);
    certo = String(certo || "").slice(0, 1000);
    if (!certo.trim()) return { erro: "correcao vazia" };
    if (!semSegredo(errado, certo)) return { erro: "segredo nao entra no armario" };
    const regra = {
      id: crypto.randomUUID(), errado, certo, nivel,
      data: new Date().toISOString(), estado: "ativa", versao: 1,
    };
    if (this.db) await this.col("regras").insertOne(regra);
    else this.regras.push(regra);
    return { regra };
  }

  async buscar(pergunta, nivelQuemPergunta = "so_pai", limite = 6) {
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
        const corpo = palavras(p.titulo + " " + p.texto);
        const pontos = termos.filter((t) => corpo.includes(t)).length;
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
      };
    }
    return {
      modo: this.modo, documentos: this.documentos.length,
      pedacos: this.pedacos.length, regras: this.regras.length,
    };
  }
}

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

module.exports = { Armario, NIVEIS };
