'use strict';

// Diamante Black — Fase 1: memoria viva minima.
// Guardar, buscar, corrigir e listar. Colecoes novas no MongoDB da Casa:
//   diamante_black_memorias, diamante_black_regras, diamante_black_conversas
// Este arquivo nao conhece a Casa por dentro: ele recebe as colecoes
// prontas (MongoDB de verdade ou a memoria local dos testes).

const crypto = require('crypto');

const COLECOES = {
  memorias: 'diamante_black_memorias',
  regras: 'diamante_black_regras',
  conversas: 'diamante_black_conversas',
};

const NIVEIS = ['so_pai', 'familia', 'publico'];

// Quem esta falando enxerga o que:
// so_pai ve tudo; familia ve familia e publico; publico so ve publico.
const NIVEIS_VISIVEIS = {
  so_pai: ['so_pai', 'familia', 'publico'],
  familia: ['familia', 'publico'],
  publico: ['publico'],
};

const PALAVRAS_VAZIAS = new Set([
  'a', 'o', 'e', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
  'um', 'uma', 'que', 'qual', 'quais', 'como', 'quando', 'onde', 'por', 'para',
  'com', 'sem', 'se', 'eu', 'voce', 'ele', 'ela', 'meu', 'minha', 'seu', 'sua',
  'isso', 'isto', 'aquilo', 'foi', 'era', 'sao', 'esta', 'estao', 'tem', 'sobre',
]);

// Segredo nunca entra na memoria: chave, token, cookie ou senha com valor.
const PADRAO_SEGREDO = /(api[_-]?key|apikey|token|senha|password|cookie|secret)\s*[:=]\s*\S+|sk-[A-Za-z0-9_-]{16,}/i;

function normalizar(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

function palavrasDe(texto) {
  return normalizar(texto)
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length >= 3 && !PALAVRAS_VAZIAS.has(p));
}

function novoId() {
  return crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex');
}

function hoje() {
  return new Date().toISOString();
}

function validarNivel(nivel) {
  return NIVEIS.includes(nivel) ? nivel : 'so_pai';
}

function contemSegredo(texto) {
  return PADRAO_SEGREDO.test(String(texto || ''));
}

// Colecao simples em memoria, so para teste local sem MongoDB.
// Imita o minimo do driver do Mongo: insertOne, find, updateOne.
function colecaoLocal() {
  const itens = [];
  return {
    itens,
    async insertOne(doc) { itens.push(doc); return { insertedId: doc._id }; },
    find(filtro = {}) {
      const achados = itens.filter((doc) =>
        Object.entries(filtro).every(([campo, valor]) => doc[campo] === valor));
      return { toArray: async () => achados.slice() };
    },
    async updateOne(filtro, atualizacao) {
      const doc = itens.find((d) =>
        Object.entries(filtro).every(([campo, valor]) => d[campo] === valor));
      if (doc && atualizacao && atualizacao.$set) Object.assign(doc, atualizacao.$set);
      return { matchedCount: doc ? 1 : 0 };
    },
  };
}

async function lerTodos(cursorOuLista) {
  if (Array.isArray(cursorOuLista)) return cursorOuLista;
  if (cursorOuLista && typeof cursorOuLista.toArray === 'function') return cursorOuLista.toArray();
  return [];
}

class MemoriaDiamanteBlack {
  // colecoes: { memorias, regras, conversas } — objetos do MongoDB
  // (db.collection(nome)) ou colecaoLocal() nos testes.
  constructor(colecoes) {
    if (!colecoes || !colecoes.memorias || !colecoes.regras || !colecoes.conversas) {
      throw new Error('MemoriaDiamanteBlack precisa das colecoes memorias, regras e conversas.');
    }
    this.memorias = colecoes.memorias;
    this.regras = colecoes.regras;
    this.conversas = colecoes.conversas;
  }

  // Ensinar texto (Fase 1). Nasce so_pai se o nivel nao for dito.
  async ensinar({ titulo, texto, tipo = 'ensinamento', fonte = 'oficial, texto', quemEnsinou = 'pai', nivel = 'so_pai', etiquetas = [], importancia = 1 } = {}) {
    if (!texto || !String(texto).trim()) throw new Error('Ensinamento vazio nao entra na memoria.');
    if (contemSegredo(texto) || contemSegredo(titulo)) {
      throw new Error('Isso parece segredo (chave, token, cookie ou senha). Segredo nao entra na memoria.');
    }
    const memoria = {
      _id: novoId(),
      titulo: String(titulo || texto).trim().slice(0, 120),
      texto: String(texto).trim(),
      tipo,
      fonte,
      data: hoje(),
      quem_ensinou: quemEnsinou,
      nivel: validarNivel(nivel),
      importancia: Number(importancia) || 1,
      etiquetas: Array.isArray(etiquetas) ? etiquetas.map((e) => normalizar(e)) : [],
      estado: 'ativa',
      versao: 1,
      historico: [],
    };
    await this.memorias.insertOne(memoria);
    return memoria;
  }

  // Busca por palavra e etiqueta, respeitando o nivel de quem pergunta.
  // Devolve memorias ativas ordenadas por relevancia, com a nota da busca.
  async buscar(pergunta, { nivel = 'so_pai', limite = 5 } = {}) {
    const palavras = palavrasDe(pergunta);
    const visiveis = NIVEIS_VISIVEIS[validarNivel(nivel)] || NIVEIS_VISIVEIS.publico;
    const todas = await lerTodos(this.memorias.find({ estado: 'ativa' }));
    const pontuadas = [];
    for (const memoria of todas) {
      if (!visiveis.includes(memoria.nivel)) continue;
      let nota = 0;
      const titulo = normalizar(memoria.titulo);
      const texto = normalizar(memoria.texto);
      const etiquetas = (memoria.etiquetas || []).map(normalizar);
      for (const palavra of palavras) {
        if (etiquetas.includes(palavra)) nota += 4;
        if (titulo.includes(palavra)) nota += 3;
        if (texto.includes(palavra)) nota += 1;
      }
      if (nota > 0) pontuadas.push({ memoria, nota: nota + (memoria.importancia || 1) * 0.1 });
    }
    pontuadas.sort((a, b) => b.nota - a.nota);
    return pontuadas.slice(0, limite).map((p) => ({ ...p.memoria, nota_busca: Math.round(p.nota * 10) / 10 }));
  }

  async buscarRegras(pergunta, { limite = 5 } = {}) {
    const palavras = palavrasDe(pergunta);
    const todas = await lerTodos(this.regras.find({ estado: 'ativa' }));
    const pontuadas = [];
    for (const regra of todas) {
      const alvo = normalizar(`${regra.quando} ${regra.faca} ${regra.exemplo_errado || ''}`);
      let nota = 0;
      for (const palavra of palavras) if (alvo.includes(palavra)) nota += 1;
      if (nota > 0) pontuadas.push({ regra, nota });
    }
    pontuadas.sort((a, b) => b.nota - a.nota);
    return pontuadas.slice(0, limite).map((p) => p.regra);
  }

  // Corrigir nao apaga: cria versao nova, aposenta a velha e guarda o
  // caminho para desfazer. Se vier "quando/faca", vira regra tambem.
  async corrigir({ id, titulo, textoCerto, quando, faca, exemploErrado, quemCorrigiu = 'pai' } = {}) {
    const ativas = await lerTodos(this.memorias.find({ estado: 'ativa' }));
    const velha = ativas.find((m) => (id && m._id === id) ||
      (titulo && normalizar(m.titulo) === normalizar(titulo)));
    let nova = null;
    if (velha && textoCerto) {
      nova = {
        ...velha,
        _id: novoId(),
        texto: String(textoCerto).trim(),
        data: hoje(),
        versao: (velha.versao || 1) + 1,
        historico: [...(velha.historico || []), { versao: velha.versao || 1, texto: velha.texto, data: velha.data }],
      };
      await this.memorias.insertOne(nova);
      await this.memorias.updateOne({ _id: velha._id }, { $set: { estado: 'aposentada', substituida_por: nova._id } });
    }
    let regra = null;
    if (quando && faca) {
      regra = {
        _id: novoId(),
        quando: String(quando).trim(),
        faca: String(faca).trim(),
        exemplo_errado: exemploErrado ? String(exemploErrado).trim() : null,
        exemplo_certo: textoCerto ? String(textoCerto).trim() : null,
        data: hoje(),
        quem_corrigiu: quemCorrigiu,
        estado: 'ativa',
      };
      await this.regras.insertOne(regra);
    }
    if (!nova && !regra) throw new Error('Correcao sem memoria achada e sem regra (quando/faca). Nada foi mudado.');
    return { memoria: nova, regra, aposentada: velha && nova ? velha._id : null };
  }

  async listar({ nivel = 'so_pai', limite = 50 } = {}) {
    const visiveis = NIVEIS_VISIVEIS[validarNivel(nivel)] || NIVEIS_VISIVEIS.publico;
    const todas = await lerTodos(this.memorias.find({ estado: 'ativa' }));
    return todas
      .filter((m) => visiveis.includes(m.nivel))
      .sort((a, b) => String(b.data).localeCompare(String(a.data)))
      .slice(0, limite);
  }

  async guardarConversa({ quem = 'pai', nivel = 'so_pai', pergunta, resposta, memoriasUsadas = [] } = {}) {
    const conversa = {
      _id: novoId(),
      quem,
      nivel: validarNivel(nivel),
      pergunta: String(pergunta || ''),
      resposta: String(resposta || ''),
      memorias_usadas: memoriasUsadas,
      data: hoje(),
    };
    await this.conversas.insertOne(conversa);
    return conversa;
  }
}

module.exports = {
  MemoriaDiamanteBlack,
  colecaoLocal,
  COLECOES,
  NIVEIS,
  NIVEIS_VISIVEIS,
  normalizar,
  palavrasDe,
  contemSegredo,
};
