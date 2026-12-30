'use strict';

// Prova local da Fase 1, sem MongoDB e sem cerebro de verdade:
// ensinar 3, perguntar de outro jeito, corrigir 1 e repetir,
// perguntar o que nao sabe, segurar memoria so_pai do publico,
// recusar segredo e fechar a porta sem chave.
// Rodar: node testes/teste-fase1.js

const assert = require('assert');
const { MemoriaDiamanteBlack, colecaoLocal } = require('../lib/diamante-black-memoria');
const { criarHandlers } = require('../routes/diamante-black');

function fakeRes() {
  return {
    statusCode: null,
    corpo: null,
    status(codigo) { this.statusCode = codigo; return this; },
    json(corpo) { this.corpo = corpo; return this; },
  };
}

async function main() {
  const memoria = new MemoriaDiamanteBlack({
    memorias: colecaoLocal(),
    regras: colecaoLocal(),
    conversas: colecaoLocal(),
  });

  // Cerebro de mentira so para o teste: devolve o que achou na memoria.
  const chamarCerebro = async ({ memorias }) =>
    memorias.length ? memorias.map((m) => m.texto).join(' ') : 'Isso eu ainda nao sei, pai.';

  const handlers = criarHandlers({
    memoria,
    chamarCerebro,
    personalidadeAtual: '(personalidade atual da Casa, inteira)',
    verificarChave: async (req) => {
      const chave = req.headers && req.headers['x-chave'];
      if (chave === 'chave-do-pai-teste') return { ok: true, nivel: 'so_pai', quem: 'pai' };
      if (chave === 'chave-publica-teste') return { ok: true, nivel: 'publico', quem: 'grupo' };
      return { ok: false };
    },
  });

  const comoPai = (body) => ({ headers: { 'x-chave': 'chave-do-pai-teste' }, body });
  const comoPublico = (body) => ({ headers: { 'x-chave': 'chave-publica-teste' }, body });

  // 1) Ensinar 3 coisas.
  for (const ensinamento of [
    { titulo: 'Quem e o pai', texto: 'O pai e Anderson, carpinteiro de forma de Muritiba-BA, criador da marca Diamante Black.', etiquetas: ['pai', 'anderson'] },
    { titulo: 'Regra do gratis', texto: 'So caminho gratis de verdade, sem cartao e sem CNPJ. Laranjada nao entra.', etiquetas: ['gratis', 'regra'] },
    { titulo: 'Segredo da familia', texto: 'A Casa e fechada: nao e venda e nao divulga link.', etiquetas: ['casa', 'fechada'] },
  ]) {
    const res = fakeRes();
    await handlers.ensinar(comoPai(ensinamento), res);
    assert.strictEqual(res.statusCode, 201, 'ensinar deveria guardar: ' + ensinamento.titulo);
  }
  console.log('OK 1 - ensinou 3 coisas, nivel so_pai por padrao');

  // 2) Perguntar de outro jeito e achar na memoria.
  let res = fakeRes();
  await handlers.conversar(comoPai({ mensagem: 'Quem criou a marca e de onde ele e?' }), res);
  assert.strictEqual(res.statusCode, 200);
  assert.ok(res.corpo.memorias_usadas.length >= 1, 'deveria usar memoria');
  assert.ok(res.corpo.resposta.includes('Anderson'), 'resposta deveria vir da memoria');
  console.log('OK 2 - perguntou de outro jeito e achou na memoria');

  // 3) Corrigir 1 e repetir a situacao: vale a versao nova, com regra.
  res = fakeRes();
  await handlers.corrigir(comoPai({
    titulo: 'Regra do gratis',
    textoCerto: 'So caminho gratis de verdade, sem cartao, sem CNPJ e sem MEI. Custo e limite ditos antes.',
    quando: 'aparecer cadastro novo',
    faca: 'conferir se e gratis de verdade no Brasil antes de guiar o pai',
  }), res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.corpo.memoria_nova.versao, 2);
  assert.ok(res.corpo.regra_criada, 'correcao deveria virar regra');
  res = fakeRes();
  await handlers.conversar(comoPai({ mensagem: 'Cadastro novo pedindo cartao, pode?' }), res);
  assert.ok(res.corpo.resposta.includes('sem MEI'), 'deveria responder com a versao corrigida');
  assert.ok(res.corpo.regras_usadas >= 1, 'deveria usar a regra de correcao');
  console.log('OK 3 - corrigiu, virou regra e nao repetiu o erro');

  // 4) Perguntar o que nao sabe: honestidade, sem inventar.
  res = fakeRes();
  await handlers.conversar(comoPai({ mensagem: 'Qual o placar do jogo de ontem em Marte?' }), res);
  assert.strictEqual(res.corpo.memorias_usadas.length, 0);
  assert.ok(res.corpo.resposta.includes('nao sei'), 'deveria admitir que nao sabe');
  console.log('OK 4 - nao sabe, admitiu, nao inventou');

  // 5) Memoria so_pai nao vaza para o publico.
  res = fakeRes();
  await handlers.conversar(comoPublico({ mensagem: 'A Casa e fechada? Divulga o link?' }), res);
  assert.strictEqual(res.corpo.memorias_usadas.length, 0, 'so_pai nao pode aparecer no publico');
  res = fakeRes();
  await handlers.listarMemoria(comoPublico({}), res);
  assert.strictEqual(res.corpo.total, 0, 'lista publica nao pode mostrar so_pai');
  console.log('OK 5 - memoria so_pai segurada do publico');

  // 6) Segredo nao entra na memoria.
  res = fakeRes();
  await handlers.ensinar(comoPai({ titulo: 'Chave', texto: 'api_key=abc123segredo' }), res);
  assert.strictEqual(res.statusCode, 400);
  console.log('OK 6 - segredo recusado');

  // 7) Sem chave, porta fechada. Publico nao ensina.
  res = fakeRes();
  await handlers.conversar({ headers: {}, body: { mensagem: 'oi' } }, res);
  assert.strictEqual(res.statusCode, 401);
  res = fakeRes();
  await handlers.ensinar(comoPublico({ titulo: 'X', texto: 'tentando ensinar' }), res);
  assert.strictEqual(res.statusCode, 403);
  console.log('OK 7 - sem chave nao entra; publico nao ensina');

  // 8) Listar memoria como pai: 3 ativas (a corrigida conta uma vez).
  res = fakeRes();
  await handlers.listarMemoria(comoPai({}), res);
  assert.strictEqual(res.corpo.total, 3);
  console.log('OK 8 - lista do pai com 3 memorias ativas');

  console.log('\nPROVA LOCAL DA FASE 1: passou em tudo.');
}

main().catch((erro) => {
  console.error('FALHOU:', erro.message);
  process.exit(1);
});
