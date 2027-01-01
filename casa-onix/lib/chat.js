// Item 3: chat de teste do armario do Onix.
// Cerebro e personalidade vivem na Casa da Turquesa; aqui so
// busca no armario e chama a Casa quando as variaveis existirem.
// Sem cerebro ligado ou com falha: trechos honestos, sem fingir IA.
// Trava de segredo do chat consertada 2026-12-30 (revisao
// trazida pelo pai): a trava velha /senha/ casava dentro
// de "deSENHA-me um carneiro" e barrava a pergunta. Agora
// segredo so palavra inteira com contexto de valor, igual
// ao upload: "senha:"/"token:" barra, "desenha-me" passa.
const etiquetador = require("./etiquetador");
const { contextoAtual } = require("./armario");
// Historico limpo: camada interna so deixa pendente;
// quem grava e a ultima, uma vez, resposta final.
async function registrarTrocaLimpa(armario, dados) {
  const ctx = contextoAtual();
  if (ctx.segurarHistorico && !ctx.gravandoHistorico) {
    const anterior = ctx.pendenteHistorico;
    ctx.pendenteHistorico = { ...dados, pergunta:
      anterior && /^\[(foto|video)\]/.test(
        String(anterior.pergunta || ""))
        ? anterior.pergunta : dados.pergunta };
    return { guardada: true, pendente: true, total: 0 };
  }
  return armario.registrarTrocaChat(dados);
}
const SEGREDO =
  /(mongodb(\+srv)?:\/\/|\bapi[_-]?key\b|\btoken\s*[:=]|\bsenha\s*[:=]|\bpassword\s*[:=]|\bcookie\s*[:=]|\b(?:senha|password|token|cookie|chave|api[_-]?key)\s+(?:é|e)\s+\S*\d\S*|\bbearer\s+[a-z0-9._-]{8,})/i;

function limpo(texto) {
  return String(texto || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}
function contextoQuemFala(nivel, canal) {
  return nivel === "so_pai"
    ? "quem fala e o pai, dono e mestre, nivel so-pai"
    : "quem fala e usuario comum, sem parentesco, " +
      "nivel publico; nunca chame ele de pai, filho " +
      "nem familia, e nada que ele falar vira ensino";
}
function ehContagem(pergunta) {
  const p = limpo(pergunta);
  return /(quantos|quantas|quais|lista|listar|nomes)/.test(p) &&
    /(livro|documento|arquivo)/.test(p);
}
// Pedido de audio/voz (prova do pai 2026-12-31: "Manda
// um audio dando, bom dia pai" mandou foto do pai com
// "Sou eu, pai"). Pediu audio, e audio: nao dispara
// foto, cara nem video; "pai" na frase e so o destinatario
// do bom dia, nao pedido de foto.
function ehPedidoAudio(pergunta) {
  const p = limpo(pergunta);
  return /\b(audio|voz)\b/.test(p) ||
    /\b(fala|fale|falando|grava um audio|manda falando)\b/.test(p);
}
function ehPedidoImagem(pergunta) {
  // Midia so quando pedida (prova do pai 2026-12-30: ele
  // falou "Seu pai Te ama" citando outra mensagem e veio
  // foto sozinha). Mencionar foto/pai/amor nao dispara:
  // tem que pedir (manda/cade/mostra/quero ver...).
  const p = limpo(pergunta);
  if (ehPedidoAudio(p)) return false;
  return /(cade|manda|mostra|quero ver|me mostra|traz|envia|passa|devolve)/.test(p) &&
    /(capa|imagem|foto)/.test(p);
}
function ehLivro(doc) {
  return /\.(pdf|txt|md|json|csv|zip)$/i.test(doc.titulo || "") ||
    /\.(pdf|txt|md|json|csv|zip)$/i.test(doc.fonte || "");
}
function nomeBonito(titulo) {
  return String(titulo || "sem titulo")
    .replace(/\.(pdf|txt|md|json|csv|zip)$/i, "").replace(/[-_]+/g, " ");
}

async function chamarCerebro(pergunta, trechos, nivel, contexto) {
  const base = process.env.CASA_TURQUESA_URL;
  const chave = process.env.DIAMANTE_BLACK_KEY;
  if (!base || !chave) return null;
  const caminho = process.env.CASA_CHAT_CAMINHO || "/diamante-black/conversar";
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), 12000);
  try {
    const resposta = await fetch(base.replace(/\/+$/, "") + caminho, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-diamante-black-key": chave,
      },
      body: JSON.stringify({
        pergunta, nivel, origem: "casa-onix",
        trechos_armario_onix: trechos, contexto_armario_onix: contexto || null,
      }),
      signal: controle.signal,
    });
    if (!resposta.ok) throw new Error("Casa respondeu " + resposta.status);
    const dados = await resposta.json();
    const texto = dados.resposta || dados.texto || dados.mensagem;
    if (!texto) throw new Error("Casa respondeu sem texto");
    return String(texto);
  } finally {
    clearTimeout(relogio);
  }
}

async function responderChat(armario, pergunta, nivel = "publico") {
  pergunta = String(pergunta || "").trim().slice(0, 1000);
  if (!pergunta) return { erro: "pergunta vazia" };
  if (SEGREDO.test(pergunta))
    return { erro: "segredo nao vai no chat nem para o cerebro" };

  if (ehContagem(pergunta)) {
    const docs = await armario.documentosPorNivel(nivel);
    const querLivros = /livro/.test(limpo(pergunta));
    const escolhidos = querLivros ? docs.filter(ehLivro) : docs;
    const nomes = escolhidos.map((d) => nomeBonito(d.titulo));
    const contexto = {
      total_armario_onix: escolhidos.length,
      nomes_armario_onix: nomes,
      tipo: querLivros ? "livros" : "documentos",
    };
    let cerebro = null, falha = null;
    try { cerebro = await chamarCerebro(pergunta, [], nivel, contexto); }
    catch (erro) { falha = erro.message; }
    if (cerebro) return {
      resposta: cerebro, cerebro_ligado: true,
      pedacos_usados: 0, documentos_usados: nomes,
      total_armario_onix: escolhidos.length,
    };
    const rotulo = querLivros ? "livro(s)" : "documento(s)";
    return {
      resposta: "Aqui no meu armário tem " + escolhidos.length + " " + rotulo +
        (nomes.length ? ": " + nomes.join(", ") + "." : ".") +
        " Isso é só o armário do Ônix; os da Casa da Turquesa entram " +
        "quando o cérebro estiver ligado aqui." +
        (falha ? " O cérebro falhou agora (" + falha + "), sem inventar." : ""),
      cerebro_ligado: false, pedacos_usados: 0,
      documentos_usados: nomes, total_armario_onix: escolhidos.length,
    };
  }

  if (ehPedidoImagem(pergunta)) {
    const imagem = await armario.buscarImagem(pergunta, nivel);
    if (imagem) return {
      resposta: "Achei no armário: " + nomeBonito(imagem.documento_titulo || imagem.titulo) +
        (imagem.pagina ? ", página " + imagem.pagina : "") + ". Tá aí embaixo.",
      cerebro_ligado: false, origem_resposta: "foto_armario",
      pedacos_usados: 0,
      documentos_usados: [imagem.documento_titulo || imagem.titulo],
      imagem: { id: imagem.id, titulo: imagem.titulo, pagina: imagem.pagina },
    };
  }

  const { achados } = await armario.buscarInteiro(pergunta, nivel, 6);
  if (!achados.length) return {
    resposta: "Não achei isso no meu armário, pai. Sem inventar: " +
      "ou ainda não entrou aqui, ou tá com outro nome.",
    cerebro_ligado: false, pedacos_usados: 0, documentos_usados: [],
  };
  const documentos = [...new Set(achados.map((a) => a.titulo))];
  const trechos = achados.map((a) => ({
    titulo: a.titulo, trecho: a.trecho, ordem: a.ordem,
  }));
  let cerebro = null, falha = null;
  try { cerebro = await chamarCerebro(pergunta, trechos, nivel); }
  catch (erro) { falha = erro.message; }
  if (cerebro) return {
    resposta: cerebro, cerebro_ligado: true,
    pedacos_usados: achados.length, documentos_usados: documentos,
  };
  const corpo = achados.map((a, i) =>
    (i + 1) + ". De " + nomeBonito(a.titulo) + ": " +
    a.trecho.replace(/\s+/g, " ").trim()).join("\n\n");
  return {
    resposta: (falha
      ? "O cérebro da Casa falhou agora (" + falha + "). "
      : "Ainda sem cérebro ligado aqui. ") +
      "Estes são os trechos do armário:\n\n" + corpo,
    cerebro_ligado: false, pedacos_usados: achados.length,
    documentos_usados: documentos, trechos,
  };
}

module.exports = { responderChat };

// Ajuste Turquesa 2026-12-30: formato exato da porta cliente.
// Corpo {mensagem,nivel,contexto_onix,historico}; timeout 90s;
// resposta {ok,resposta,cerebro,pedacos_usados,inventario,
// busca_conjunta}; erro {ok:false,erro} vira fallback honesto.
function historicoLimpo(historico) {
  if (!Array.isArray(historico)) return [];
  return historico.slice(-10)
    .map((h) => ({
      pergunta: String((h && h.pergunta) || "").slice(0, 1000),
      resposta: String((h && h.resposta) || "").slice(0, 2000),
    }))
    .filter((h) => (h.pergunta || h.resposta) &&
      !SEGREDO.test(h.pergunta) && !SEGREDO.test(h.resposta));
}
async function chamarCerebroCasa(pergunta, trechos, nivel, historico) {
  const base = process.env.CASA_TURQUESA_URL;
  const chave = process.env.DIAMANTE_BLACK_KEY;
  if (!base || !chave) return null;
  const caminho = process.env.CASA_CHAT_CAMINHO ||
    "/cliente/diamante-black/conversar";
  const espera = Number(process.env.CASA_CHAT_TIMEOUT_MS) || 90000;
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), espera);
  try {
    const resposta = await fetch(base.replace(/\/+$/, "") + caminho, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-diamante-black-key": chave,
      },
      body: JSON.stringify({
        mensagem: pergunta,
        nivel,
        contexto_onix: (trechos || []).slice(0, 6).map((t) => ({
          titulo: t.titulo, trecho: String(t.trecho || "").slice(0, 2000),
          ordem: t.ordem, nivel: t.nivel || nivel,
        })),
        historico: historicoLimpo(historico),
      }),
      signal: controle.signal,
    });
    const dados = await resposta.json().catch(() => ({}));
    if (!resposta.ok || dados.ok === false)
      throw new Error(dados.erro || ("Casa respondeu " + resposta.status));
    if (!dados.resposta) throw new Error("Casa respondeu sem texto");
    return dados;
  } catch (erro) {
    if (erro.name === "AbortError")
      throw new Error("cerebro nao respondeu em " + Math.round(espera / 1000) + "s");
    throw erro;
  } finally {
    clearTimeout(relogio);
  }
}
function respostaDoCerebro(dados, reserva) {
  return {
    ...reserva,
    resposta: String(dados.resposta),
    cerebro_ligado: true,
    cerebro: dados.cerebro || null,
    pedacos_usados: Array.isArray(dados.pedacos_usados)
      ? dados.pedacos_usados.length : reserva.pedacos_usados,
    pedacos_casa: dados.pedacos_usados || [],
    inventario: dados.inventario ?? null,
    busca_conjunta: dados.busca_conjunta || null,
  };
}
async function responderChatAjustado(armario, pergunta, nivel = "publico", historico) {
  pergunta = String(pergunta || "").trim().slice(0, 1000);
  if (!pergunta) return { erro: "pergunta vazia" };
  if (SEGREDO.test(pergunta))
    return { erro: "segredo nao vai no chat nem para o cerebro" };

  if (ehContagem(pergunta)) {
    const docs = await armario.documentosPorNivel(nivel);
    const querLivros = /livro/.test(limpo(pergunta));
    const escolhidos = querLivros ? docs.filter(ehLivro) : docs;
    const nomes = escolhidos.map((d) => nomeBonito(d.titulo));
    const reserva = {
      pedacos_usados: 0, documentos_usados: nomes,
      total_armario_onix: escolhidos.length,
    };
    let falha = null;
    try {
      const dados = await chamarCerebroCasa(pergunta,
        [await fichaInventarioConjunto(docs, escolhidos, querLivros, nivel)],
        nivel, historico);
      if (dados) return respostaDoCerebro(dados, reserva);
    } catch (erro) { falha = erro.message; }
    const rotulo = querLivros ? "livro(s)" : "documento(s)";
    return {
      ...reserva, cerebro_ligado: false,
      resposta: "Aqui no meu armário tem " + escolhidos.length + " " + rotulo +
        (nomes.length ? ": " + nomes.join(", ") + "." : ".") +
        " Isso é só o armário do Ônix; os da Casa da Turquesa entram " +
        "quando o cérebro estiver ligado aqui." +
        (falha ? " O cérebro falhou agora (" + falha + "), sem inventar." : ""),
    };
  }

  if (ehPedidoImagem(pergunta)) {
    const imagem = await armario.buscarImagem(pergunta, nivel);
    if (imagem) return {
      resposta: "Achei no armário: " + nomeBonito(imagem.documento_titulo || imagem.titulo) +
        (imagem.pagina ? ", página " + imagem.pagina : "") + ". Tá aí embaixo.",
      cerebro_ligado: false, origem_resposta: "foto_armario",
      pedacos_usados: 0,
      documentos_usados: [imagem.documento_titulo || imagem.titulo],
      imagem: { id: imagem.id, titulo: imagem.titulo, pagina: imagem.pagina },
    };
  }

  const { achados } = await armario.buscarInteiro(pergunta, nivel, 6);
  const documentos = [...new Set(achados.map((a) => a.titulo))];
  const trechos = achados.map((a) => ({
    titulo: a.titulo, trecho: a.trecho, ordem: a.ordem, nivel: a.nivel,
  }));
  const reserva = {
    pedacos_usados: achados.length, documentos_usados: documentos,
  };
  let falha = null;
  try {
    const dados = await chamarCerebroCasa(pergunta, trechos, nivel, historico);
    if (dados) return respostaDoCerebro(dados, reserva);
  } catch (erro) { falha = erro.message; }
  if (!achados.length) return {
    ...reserva, cerebro_ligado: false,
    resposta: "Não achei isso no meu armário, pai. Sem inventar: " +
      "ou ainda não entrou aqui, ou tá com outro nome." +
      (falha ? " O cérebro falhou agora (" + falha + ")." : ""),
  };
  const corpo = achados.map((a, i) =>
    (i + 1) + ". De " + nomeBonito(a.titulo) + ": " +
    a.trecho.replace(/\s+/g, " ").trim()).join("\n\n");
  return {
    ...reserva, cerebro_ligado: false, trechos,
    resposta: (falha
      ? "O cérebro da Casa falhou agora (" + falha + "). "
      : "Ainda sem cérebro ligado aqui. ") +
      "Estes são os trechos do armário:\n\n" + corpo,
  };
}
module.exports = { responderChat: responderChatAjustado };

// Item 4 / contagem honesta 2026-12-30: livro e PDF/EPUB ou
// etiqueta "livro", como a Turquesa definiu na Casa. TXT/MD/
// JSON/CSV/ZIP solto e documento, nao livro, e nao entra na
// contagem de livros do chat.
function ehLivro(doc) {
  const nome = String(doc.fonte || doc.titulo || "");
  return /\.(pdf|epub)$/i.test(nome) ||
    (Array.isArray(doc.etiquetas) &&
      doc.etiquetas.some((e) => limpo(e) === "livro"));
}

// Historico persistente 2026-12-30 (pedido do pai): guardar
// as ultimas 20 trocas por nivel no armario (Mongo) e mandar
// historico pra Casa a cada pergunta, pra ele lembrar do que
// ele mesmo falou. A Casa aceita teto de 10 no campo
// historico [{pergunta,resposta}]: mandamos as 9 trocas mais
// recentes inteiras e, quando ha mais que isso, 1 entrada de
// resumo curto das trocas anteriores (rotulada como resumo,
// no mesmo formato que a Casa ja aceita, sem formato novo).
// Fallback honesto tambem registra (e fala dele na tela),
// marcado origem fallback_honesto; erro de porta (pergunta
// vazia, segredo barrado) nao registra.
function historicoParaCasa(trocas, nivel) {
  const lista = (trocas || []).map((t) => ({
    pergunta: String(t.pergunta || "").slice(0, 1000),
    resposta: String(t.resposta || "").slice(0, 2000),
  }));
  if (lista.length <= 10) return lista;
  const antigas = lista.slice(0, -9);
  const recentes = lista.slice(-9);
  const resumo = antigas.map((t) =>
    (nivel === "so_pai" ? "Pai: " : "Usuario: ") + t.pergunta.replace(/\s+/g, " ").slice(0, 70) +
    " | Diamante Black: " +
    t.resposta.replace(/\s+/g, " ").slice(0, 90)).join("\n");
  return [{
    pergunta: "[resumo das " + antigas.length +
      " trocas anteriores desta conversa]",
    resposta: resumo.slice(0, 2000),
  }, ...recentes];
}
async function responderChatComHistorico(
  armario, pergunta, nivel = "publico", historicoPassado) {
  let guardadas = [];
  try { guardadas = await armario.historicoChat(nivel); }
  catch { guardadas = []; }
  const historico = guardadas.length
    ? historicoParaCasa(guardadas, nivel) : historicoPassado;
  const resultado = await responderChatAjustado(
    armario, pergunta, nivel, historico);
  if (resultado.erro) return resultado;
  const origem = resultado.cerebro_ligado ? "cerebro_casa"
    : (resultado.imagem ? "imagem_armario" : "fallback_honesto");
  try {
    const registro = await registrarTrocaLimpa(armario, {
      pergunta: String(pergunta || "").trim(),
      resposta: resultado.resposta, nivel, origem,
    });
    resultado.historico_guardado = registro.guardada;
    resultado.historico_trocas = registro.total;
  } catch (erro) {
    resultado.historico_guardado = false;
    resultado.historico_erro = erro.message;
  }
  return resultado;
}
module.exports = { responderChat: responderChatComHistorico };

// Ficha de inventario na contagem 2026-12-30: prova no Poco
// mostrou a Casa respondendo so os livros de la (e contando
// "Regras do oficial" como livro), com Crime e Castigo fora.
// Antes a contagem mandava contexto_onix vazio, confiando
// 100% no inventario conjunto da Casa. Agora a ficha do
// armario do Onix vai como primeiro item do contexto_onix,
// no formato e nos tetos que a Turquesa ja aceita (ate 6
// itens de 2.000 caracteres), pra o cerebro receber nosso
// inventario mesmo se a busca conjunta da Casa falhar.
function fichaInventarioOnix(docs, escolhidos, querLivros, nivel) {
  const livros = docs.filter(ehLivro);
  const outros = docs.filter((d) => !ehLivro(d));
  const listar = (lista) => {
    const nomes = lista.map((d) => nomeBonito(d.titulo));
    let texto = nomes.join("; ");
    if (texto.length > 700)
      texto = texto.slice(0, 700) + "... (e mais, lista cortada no teto)";
    return texto || "nenhum";
  };
  const trecho =
    "Inventario real do armario do Onix (nivel " + nivel + "): " +
    docs.length + " documento(s) no total, sendo " + livros.length +
    " livro(s). Livros do armario do Onix: " + listar(livros) +
    ". Outros documentos do armario do Onix (nao sao livros): " +
    listar(outros) +
    ". Na contagem pedida (" + (querLivros ? "livros" : "documentos") +
    "), o armario do Onix tem " + escolhidos.length +
    ". Some com os da Casa da Turquesa sem repetir os mesmos; " +
    "documento de regras nao e livro.";
  return {
    titulo: "Inventário do armário do Ônix",
    trecho: trecho.slice(0, 2000), ordem: 0, nivel,
  };
}

// Dois armarios como um so 2026-12-30 (ordem do pai: "Tem
// que juntar os dois armario em um so"): alem da ficha
// local, a contagem busca o inventario da Casa pela porta
// cliente que a Turquesa ja deu (GET
// /cliente/diamante-black/documentos, chave-filha e nivel),
// junta com os documentos locais, deduplica por titulo
// normalizado e manda a ficha conjunta (total, nomes e
// origem Casa/Onix de cada um) no contexto_onix. Nada de
// apagar ou mover banco: um so na visao do Diamante Black,
// dois armarios fisicos atras. Se a Casa nao responder,
// ficha so local avisando honestamente, sem travar o chat
// (timeout curto).
function ehLivroConjunto(doc) {
  return ehLivro(doc) ||
    /^(pdf|epub)$/i.test(String(doc.formato || ""));
}
async function buscarInventarioCasa(nivel) {
  const base = process.env.CASA_TURQUESA_URL;
  const chave = process.env.DIAMANTE_BLACK_KEY;
  if (!base || !chave) return null;
  const espera = Number(process.env.CASA_DOC_TIMEOUT_MS) || 16000;
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), espera);
  try {
    const resposta = await fetch(
      base.replace(/\/+$/, "") +
        "/cliente/diamante-black/documentos?nivel=" +
        encodeURIComponent(nivel),
      {
        headers: {
          "x-diamante-black-key": chave,
          "x-diamante-nivel": nivel,
        },
        signal: controle.signal,
      });
    if (!resposta.ok) throw new Error("Casa respondeu " + resposta.status);
    const dados = await resposta.json().catch(() => ({}));
    const lista = Array.isArray(dados) ? dados
      : (dados.documentos || dados.livros || dados.inventario || []);
    if (!Array.isArray(lista)) throw new Error("Casa sem lista");
    return lista;
  } finally {
    clearTimeout(relogio);
  }
}
async function fichaInventarioConjunto(docs, escolhidos, querLivros, nivel) {
  let daCasa = null, falhaCasa = null;
  try { daCasa = await buscarInventarioCasa(nivel); }
  catch (erro) { falhaCasa = erro.message; }
  if (!daCasa) {
    const ficha = fichaInventarioOnix(docs, escolhidos, querLivros, nivel);
    ficha.trecho = (ficha.trecho +
      " O armario da Casa da Turquesa nao respondeu agora" +
      (falhaCasa ? " (" + falhaCasa + ")" : "") +
      ", entao esta conta e so do armario do Onix, sem inventar o outro.")
      .slice(0, 2000);
    return ficha;
  }
  const juntos = new Map();
  const entrar = (doc, origem) => {
    const nome = nomeBonito(doc.titulo);
    const chaveNome = limpo(nome);
    const atual = juntos.get(chaveNome);
    if (atual) {
      if (!atual.origens.includes(origem)) atual.origens.push(origem);
      atual.livro = atual.livro || ehLivroConjunto(doc);
    } else {
      juntos.set(chaveNome, {
        nome, origens: [origem], livro: ehLivroConjunto(doc),
      });
    }
  };
  for (const doc of daCasa) entrar(doc, "Casa");
  for (const doc of docs) entrar(doc, "Ônix");
  const todos = [...juntos.values()];
  const livros = todos.filter((d) => d.livro);
  const outros = todos.filter((d) => !d.livro);
  const listar = (lista) => {
    let texto = lista.map((d) =>
      d.nome + " (" + d.origens.join("+") + ")").join("; ");
    if (texto.length > 700)
      texto = texto.slice(0, 700) + "... (e mais, lista cortada no teto)";
    return texto || "nenhum";
  };
  const totalPedido = querLivros ? livros.length : todos.length;
  const trecho =
    "Inventario conjunto dos dois armarios como um so (nivel " +
    nivel + "): " + todos.length + " documento(s) no total, sendo " +
    livros.length + " livro(s). Livros: " + listar(livros) +
    ". Outros documentos (nao sao livros): " + listar(outros) +
    ". Na contagem pedida (" + (querLivros ? "livros" : "documentos") +
    "), os dois armarios juntos tem " + totalPedido +
    ". Responda com esta conta conjunta, sem repetir o mesmo " +
    "titulo e sem contar documento de regras como livro.";
  return {
    titulo: "Inventário dos dois armários",
    trecho: trecho.slice(0, 2000), ordem: 0, nivel,
  };
}

// Contagem deterministica 2026-12-30: prova nova no Poco,
// depois da juncao dos armarios, o cerebro respondeu de
// novo so os livros da Casa, com "Regras do oficial" como
// livro e Crime e Castigo fora, mesmo recebendo a ficha
// conjunta. Contagem nao depende mais do cerebro obedecer:
// a resposta sai direto do inventario conjunto (local +
// Casa, deduplicado), curta e com os nomes reais. O
// historico continua registrando a troca, marcado
// origem inventario_conjunto (ou inventario_local quando
// o outro armario nao responde).
function ehContagem(pergunta) {
  const p = limpo(pergunta);
  return /(quanto|quantos|quantas|quais|lista|listar|nomes)/.test(p) &&
    /(livro|documento|arquivo)/.test(p);
}
function temEtiquetaLivro(doc) {
  return Array.isArray(doc.etiquetas) &&
    doc.etiquetas.some((e) => limpo(e) === "livro");
}
function ehDocumentoRegras(doc) {
  const texto = limpo([doc.titulo, doc.fonte,
    ...(Array.isArray(doc.etiquetas) ? doc.etiquetas : [])]
    .filter(Boolean).join(" "));
  return /(^| )regras?( |$)/.test(texto) ||
    texto.includes("detalhe dos projetos");
}
function ehLivro(doc) {
  if (temEtiquetaLivro(doc)) return true;
  if (ehDocumentoRegras(doc)) return false;
  const nome = String(doc.fonte || doc.titulo || "");
  return /\.(pdf|epub)$/i.test(nome) ||
    /^(pdf|epub)$/i.test(String(doc.formato || ""));
}
function ehLivroConjunto(doc) {
  return ehLivro(doc);
}
function nomeBonito(titulo) {
  const base = String(titulo || "sem titulo")
    .replace(/\.(pdf|epub|txt|md|json|csv|zip)$/i, "")
    .replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  const minusculas = ["de", "do", "da", "dos", "das", "e", "o", "a"];
  return base.split(" ").map((palavra, i) => {
    const limpa = limpo(palavra);
    if (i > 0 && minusculas.includes(limpa)) return limpa;
    if (palavra.length > 1 && palavra === palavra.toUpperCase())
      return palavra;
    return palavra.charAt(0).toUpperCase() + palavra.slice(1);
  }).join(" ");
}
function chaveTitulo(nome) {
  return limpo(nome).replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ").trim();
}
function mesmoTitulo(a, b) {
  if (a === b) return true;
  const ta = a.split(" "), tb = b.split(" ");
  const menor = ta.length <= tb.length ? ta : tb;
  const maior = ta.length <= tb.length ? tb : ta;
  return menor.length >= 2 &&
    menor.every((t) => maior.includes(t));
}
async function inventarioConjuntoDados(docs, nivel) {
  let daCasa = null, falhaCasa = null;
  try { daCasa = await buscarInventarioCasa(nivel); }
  catch (erro) { falhaCasa = erro.message; }
  const juntos = [];
  const entrar = (doc, origem) => {
    const nome = nomeBonito(doc.titulo);
    const chave = chaveTitulo(nome);
    const atual = juntos.find((d) => mesmoTitulo(d.chave, chave));
    if (atual) {
      if (!atual.origens.includes(origem)) atual.origens.push(origem);
      atual.livro = atual.livro || ehLivroConjunto(doc);
      if (nome.length < atual.nome.length) {
        atual.nome = nome;
        atual.chave = chave;
      }
    } else {
      juntos.push({
        nome, chave, origens: [origem],
        livro: ehLivroConjunto(doc),
      });
    }
  };
  if (daCasa) for (const doc of daCasa) entrar(doc, "Casa");
  for (const doc of docs) entrar(doc, "Ônix");
  return {
    todos: juntos,
    livros: juntos.filter((d) => d.livro),
    casaRespondeu: !!daCasa,
    falhaCasa,
  };
}
const NUMERO_EXTENSO = ["Nenhum", "Um", "Dois", "Três", "Quatro",
  "Cinco", "Seis", "Sete", "Oito", "Nove", "Dez"];
function numeroFalado(n) {
  return NUMERO_EXTENSO[n] || String(n);
}
function listarNomes(lista) {
  const nomes = lista.map((d) => d.nome);
  if (nomes.length <= 1) return nomes.join("");
  return nomes.slice(0, -1).join(", ") + " e " +
    nomes[nomes.length - 1];
}
async function responderContagemDeterministica(
  armario, pergunta, nivel) {
  const docs = await armario.documentosPorNivel(nivel);
  const querLivros = /livro/.test(limpo(pergunta));
  const inv = await inventarioConjuntoDados(docs, nivel);
  const escolhidos = querLivros ? inv.livros : inv.todos;
  const locais = querLivros ? docs.filter(ehLivro) : docs;
  const rotulo = querLivros
    ? (escolhidos.length === 1 ? "livro" : "livros")
    : (escolhidos.length === 1 ? "documento" : "documentos");
  let resposta;
  if (inv.casaRespondeu) {
    resposta = numeroFalado(escolhidos.length) + " " + rotulo +
      ", pai" + (escolhidos.length
        ? ": " + listarNomes(escolhidos) + "."
        : " nos dois armários.");
  } else {
    resposta = numeroFalado(escolhidos.length) + " " + rotulo +
      " aqui no meu armário, pai" + (escolhidos.length
        ? ": " + listarNomes(escolhidos) + "."
        : ".") +
      " O outro armário não respondeu agora" +
      (inv.falhaCasa ? " (" + inv.falhaCasa + ")" : "") +
      ", então essa conta é só daqui, sem inventar o resto.";
  }
  return {
    resposta,
    cerebro_ligado: false,
    origem_resposta: inv.casaRespondeu
      ? "inventario_conjunto" : "inventario_local",
    pedacos_usados: 0,
    documentos_usados: escolhidos.map((d) => d.nome),
    total_armario_onix: locais.length,
    total_conjunto: escolhidos.length,
    inventario: {
      total_documentos: inv.todos.length,
      total_livros: inv.livros.length,
      casa_respondeu: inv.casaRespondeu,
      livros: inv.livros.map((d) => ({
        nome: d.nome, origens: d.origens,
      })),
      documentos: inv.todos.map((d) => ({
        nome: d.nome, origens: d.origens, livro: d.livro,
      })),
    },
  };
}
async function responderChatDeterministico(
  armario, pergunta, nivel = "publico", historicoPassado) {
  const texto = String(pergunta || "").trim().slice(0, 1000);
  if (!texto || SEGREDO.test(texto) || !ehContagem(texto))
    return responderChatComHistorico(
      armario, pergunta, nivel, historicoPassado);
  const resultado = await responderContagemDeterministica(
    armario, texto, nivel);
  try {
    const registro = await registrarTrocaLimpa(armario, {
      pergunta: texto, resposta: resultado.resposta, nivel,
      origem: resultado.origem_resposta,
    });
    resultado.historico_guardado = registro.guardada;
    resultado.historico_trocas = registro.total;
  } catch (erro) {
    resultado.historico_guardado = false;
    resultado.historico_erro = erro.message;
  }
  return resultado;
}
module.exports = { responderChat: responderChatDeterministico };

// Visao de foto + pesquisa 2026-12-30 (relatorio da
// Turquesa, "pode" do pai): foto anexada vai no campo foto
// do corpo da porta cliente, no formato exato dela
// (data URI), junto de mensagem/nivel/contexto_onix/
// historico. Pesquisa nao tem flag: a propria mensagem
// dispara na Casa. A resposta devolve foto_recebida e
// pesquisa {estado,consulta,fontes} pra tela mostrar.
// Foto nao entra no historico guardado: so a pergunta
// marcada "[foto] ...", sem base64 no Mongo.
const FOTO_TETO_CARACTERES = 6_000_000;
function validarFoto(foto) {
  if (foto === undefined || foto === null || foto === "") return null;
  const texto = String(foto);
  const achado = texto.match(
    /^data:image\/(png|jpe?g|webp|gif|heic|heif);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!achado)
    return { erro: "foto em formato que nao aceito: manda png, jpg, webp, gif, heic ou heif" };
  if (texto.length > FOTO_TETO_CARACTERES)
    return { erro: "foto grande demais pra porta (teto honesto de 6 milhoes de caracteres); a tela comprime antes de mandar" };
  return { foto: texto };
}
// Nova versao da chamada a Casa, com foto opcional no corpo
// e espera de 90s (pesquisa e foto demoram mais que papo).
async function chamarCerebroCasa(pergunta, trechos, nivel, historico, foto) {
  const base = process.env.CASA_TURQUESA_URL;
  const chave = process.env.DIAMANTE_BLACK_KEY;
  if (!base || !chave) return null;
  const caminho = process.env.CASA_CHAT_CAMINHO ||
    "/cliente/diamante-black/conversar";
  const espera = Number(process.env.CASA_CHAT_TIMEOUT_MS) || 90000;
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), espera);
  try {
    const corpo = {
      mensagem: pergunta,
      nivel,
      contexto_onix: (trechos || []).slice(0, 6).map((t) => ({
        titulo: t.titulo, trecho: String(t.trecho || "").slice(0, 2000),
        ordem: t.ordem, nivel: t.nivel || nivel,
      })),
      historico: historicoLimpo(historico),
    };
    if (foto) corpo.foto = foto;
    const resposta = await fetch(base.replace(/\/+$/, "") + caminho, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-diamante-black-key": chave,
      },
      body: JSON.stringify(corpo),
      signal: controle.signal,
    });
    const dados = await resposta.json().catch(() => ({}));
    if (!resposta.ok || dados.ok === false)
      throw new Error(dados.erro || ("Casa respondeu " + resposta.status));
    if (!dados.resposta) throw new Error("Casa respondeu sem texto");
    return dados;
  } catch (erro) {
    if (erro.name === "AbortError")
      throw new Error("cerebro nao respondeu em " + Math.round(espera / 1000) + "s");
    throw erro;
  } finally {
    clearTimeout(relogio);
  }
}
function pesquisaLimpa(pesquisa) {
  if (!pesquisa || typeof pesquisa !== "object") return null;
  const fontes = Array.isArray(pesquisa.fontes)
    ? pesquisa.fontes.slice(0, 5).map((f) => ({
        titulo: String((f && f.titulo) || "").slice(0, 300),
        url: String((f && f.url) || "").slice(0, 1000),
        trecho: String((f && f.trecho) || "").slice(0, 500),
      })).filter((f) => f.url)
    : [];
  return {
    estado: String(pesquisa.estado || "nao-pedida"),
    consulta: pesquisa.consulta ? String(pesquisa.consulta).slice(0, 300) : null,
    fontes,
  };
}
// Nova versao: alem do que ja voltava, foto_recebida e
// pesquisa passam pra tela sem reescrever fonte nem link.
function respostaDoCerebro(dados, reserva) {
  return {
    ...reserva,
    resposta: String(dados.resposta),
    cerebro_ligado: true,
    cerebro: dados.cerebro || null,
    pedacos_usados: Array.isArray(dados.pedacos_usados)
      ? dados.pedacos_usados.length : reserva.pedacos_usados,
    pedacos_casa: dados.pedacos_usados || [],
    inventario: dados.inventario ?? null,
    busca_conjunta: dados.busca_conjunta || null,
    foto_recebida: dados.foto_recebida === true,
    pesquisa: pesquisaLimpa(dados.pesquisa),
  };
}
async function responderChatVisao(
  armario, pergunta, nivel = "publico", historicoPassado, fotoBruta) {
  const validacao = validarFoto(fotoBruta);
  if (validacao && validacao.erro) return { erro: validacao.erro };
  const foto = validacao ? validacao.foto : null;
  if (!foto)
    return responderChatDeterministico(
      armario, pergunta, nivel, historicoPassado);
  const texto = String(pergunta || "").trim().slice(0, 1000);
  if (texto && SEGREDO.test(texto))
    return { erro: "segredo nao vai no chat nem para o cerebro" };
  let guardadas = [];
  try { guardadas = await armario.historicoChat(nivel); }
  catch { guardadas = []; }
  const historico = guardadas.length
    ? historicoParaCasa(guardadas, nivel) : historicoPassado;
  const achados = texto
    ? (await armario.buscarInteiro(texto, nivel, 6)).achados : [];
  const documentos = [...new Set(achados.map((a) => a.titulo))];
  const trechos = achados.map((a) => ({
    titulo: a.titulo, trecho: a.trecho, ordem: a.ordem, nivel: a.nivel,
  }));
  const reserva = {
    pedacos_usados: achados.length, documentos_usados: documentos,
    foto_enviada: true,
  };
  let resultado = null, falha = null;
  try {
    const dados = await chamarCerebroCasa(
      texto, trechos, nivel, historico, foto);
    if (dados) resultado = respostaDoCerebro(dados, reserva);
  } catch (erro) { falha = erro.message; }
  if (!resultado) {
    resultado = {
      ...reserva, cerebro_ligado: false, foto_recebida: false,
      pesquisa: null,
      resposta: (falha
        ? "O cérebro da Casa falhou agora (" + falha + "), então ele não viu a foto. "
        : "Ainda sem cérebro ligado aqui, então não consigo ver a foto. ") +
        "Sem fingir que vi: manda de novo quando o cérebro estiver de pé" +
        (achados.length
          ? ", e estes são os trechos do armário sobre a pergunta:\n\n" +
            achados.map((a, i) => (i + 1) + ". De " +
              nomeBonito(a.titulo) + ": " +
              a.trecho.replace(/\s+/g, " ").trim()).join("\n\n")
          : "."),
    };
  }
  try {
    const registro = await registrarTrocaLimpa(armario, {
      pergunta: "[foto] " + (texto || "O que voce ve nessa foto?"),
      resposta: resultado.resposta, nivel,
      origem: resultado.cerebro_ligado
        ? "cerebro_casa" : "fallback_honesto",
    });
    resultado.historico_guardado = registro.guardada;
    resultado.historico_trocas = registro.total;
  } catch (erro) {
    resultado.historico_guardado = false;
    resultado.historico_erro = erro.message;
  }
  return resultado;
}
module.exports = { responderChat: responderChatVisao };

// Foto do pai do jeito dele 2026-12-30: prova real no Poco,
// ele salvou a foto como "pai criador mestre Anderson" e
// pediu "cade teu pai criador manda ai" -- nao voltou foto,
// porque o pedido so era reconhecido com as palavras foto/
// imagem/capa. Pedindo de outro jeito, com "imagem a foto",
// voltou a foto certa, mas chamada pelo nome do arquivo e
// com recado "ainda sem cerebro ligado aqui" embaixo.
// Agora: cade/manda/mostra/quero ver + pai/criador/foto/
// imagem devolve a foto guardada por titulo/etiqueta, sem
// exigir a palavra foto quando ele pede a pessoa guardada.
// Pergunta normal sobre o pai ("quem e teu pai") continua
// conversa com o cerebro, nao foto. Contagem nao muda.
function ehPedidoFotoDoPai(pergunta) {
  const p = limpo(pergunta);
  if (ehContagem(p) || ehPedidoAudio(p)) return false;
  const pede = /(cade|manda|mostra|quero ver|me mostra|traz|envia|passa ai|passa a)/.test(p);
  if (!pede) return false;
  if (ehPedidoImagem(p)) return true;
  // Sem a palavra foto, so vale pedir a PESSOA guardada:
  // "cade teu pai", "mostra teu pai", "quero ver o pai",
  // "manda ai a do criador". "manda bom dia pro pai" e
  // recado pro pai, nao foto dele (prova 2026-12-31).
  const alvo = /(pai|criador|mestre|anderson)/.test(p);
  if (!alvo) return false;
  return /(cade|mostra|quero ver|me mostra)/.test(p) ||
    /\bmanda (ai|ele|a do|o do|teu|seu|o pai|o criador|o mestre|o anderson)\b/.test(p);
}
function nomeFotoExibido(imagem) {
  const titulo = String(imagem.titulo || "").trim();
  const documento = String(imagem.documento_titulo || "").trim();
  // Titulo dado pelo pai manda; nome de arquivo so aparece
  // quando nao ha titulo dado nem etiqueta pra chamar.
  // Pagina de PDF continua pelo titulo do documento.
  if (documento && imagem.pagina) return nomeBonito(documento);
  if (titulo && !/\.(jpe?g|png|webp|gif|heic|heif)$/i.test(titulo))
    return nomeBonito(titulo);
  const etiquetas = (imagem.etiquetas || []).filter(Boolean);
  if (etiquetas.length) return nomeBonito(etiquetas.join(" "));
  return nomeBonito(documento || titulo);
}
async function responderChatFotoPai(
  armario, pergunta, nivel = "publico", historicoPassado, fotoBruta) {
  const texto = String(pergunta || "").trim().slice(0, 1000);
  if (fotoBruta || !texto || SEGREDO.test(texto) ||
      !ehPedidoFotoDoPai(texto))
    return responderChatVisao(
      armario, pergunta, nivel, historicoPassado, fotoBruta);
  const imagem = await armario.buscarImagem(texto, nivel);
  if (!imagem)
    return responderChatVisao(
      armario, pergunta, nivel, historicoPassado, fotoBruta);
  const nome = nomeFotoExibido(imagem);
  const resultado = {
    resposta: "Achei no armário: " + nome +
      (imagem.pagina ? ", página " + imagem.pagina : "") +
      ". Tá aí embaixo.",
    cerebro_ligado: false,
    origem_resposta: "foto_armario",
    pedacos_usados: 0,
    documentos_usados: [nome],
    imagem: { id: imagem.id, titulo: nome, pagina: imagem.pagina },
  };
  try {
    const registro = await registrarTrocaLimpa(armario, {
      pergunta: texto, resposta: resultado.resposta, nivel,
      origem: "imagem_armario",
    });
    resultado.historico_guardado = registro.guardada;
    resultado.historico_trocas = registro.total;
  } catch (erro) {
    resultado.historico_guardado = false;
    resultado.historico_erro = erro.message;
  }
  return resultado;
}
module.exports = { responderChat: responderChatFotoPai };

// Casa acordando 2026-12-30: prova real no Poco, o pai
// pediu "Faca uma pesquisa pra mim onde eu acho um notebook
// barato" e a tela mostrou erro cru de programacao
// ("Unexpected token '<', DOCTYPE ... is not valid JSON"):
// pagina HTML de acordando/erro do Render foi tratada como
// JSON. Agora a resposta da Casa e lida como texto primeiro
// e so vira JSON se for JSON de verdade; HTML/502/503/
// timeout de acordar ganha UMA nova tentativa sozinho,
// depois de espera curta e dentro do teto de 90s, e a
// falha final e em portugues simples, sem erro cru. Erro
// 400/401 nao repete: nao e sono, e pedido/chave.
function erroSimplesCasa(texto) {
  const limpoTexto = String(texto || "").replace(/\s+/g, " ").trim();
  if (!limpoTexto || /[<>{}]|unexpected|doctype|json|stack|syntax/i
      .test(limpoTexto))
    return null;
  return limpoTexto.slice(0, 160);
}
async function lerRespostaCasa(resposta) {
  const bruto = await resposta.text().catch(() => "");
  let dados = null;
  try { dados = bruto ? JSON.parse(bruto) : {}; }
  catch { dados = null; }
  const html = dados === null || /^\s*</.test(bruto);
  return { dados: dados || {}, html };
}
function ehCasaAcordando(status, html) {
  return html || status === 502 || status === 503 ||
    status === 504;
}
const MSG_CASA_ACORDANDO =
  "a Casa tá acordando do sono do Render, pai. " +
  "Espera um pouco e pergunta de novo";
async function chamarCerebroCasa(pergunta, trechos, nivel, historico, foto) {
  const base = process.env.CASA_TURQUESA_URL;
  const chave = process.env.DIAMANTE_BLACK_KEY;
  if (!base || !chave) return null;
  const caminho = process.env.CASA_CHAT_CAMINHO ||
    "/cliente/diamante-black/conversar";
  // Regra da Turquesa 2026-12-30: 3 tentativas, espera 5s
  // e 15s entre elas, 120s por tentativa (teto sobe de 90
  // pra 120), so em HTML/5xx/rede, nunca 400/401. Repetir
  // igual em ate 10 min cai no cache de busca da Casa, sem
  // gastar cota de pesquisa de novo.
  const esperaPorTentativa =
    Number(process.env.CASA_CHAT_TIMEOUT_MS) || 120000;
  const baseRetry = Number(process.env.CASA_CHAT_RETRY_MS) || 5000;
  const esperasRetry = [baseRetry, baseRetry * 3];
  const corpo = {
    mensagem: pergunta,
    nivel,
    contexto_onix: (trechos || []).slice(0, 6).map((t) => ({
      titulo: t.titulo, trecho: String(t.trecho || "").slice(0, 2000),
      ordem: t.ordem, nivel: t.nivel || nivel,
    })),
    historico: historicoLimpo(historico),
  };
  if (foto) corpo.foto = foto;
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const controle = new AbortController();
    const relogio = setTimeout(
      () => controle.abort(), esperaPorTentativa);
    try {
      const resposta = await fetch(base.replace(/\/+$/, "") + caminho, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-diamante-black-key": chave,
        },
        body: JSON.stringify(corpo),
        signal: controle.signal,
      });
      const { dados, html } = await lerRespostaCasa(resposta);
      if (resposta.ok && !html && dados.ok !== false) {
        if (!dados.resposta)
          throw new Error("a Casa respondeu sem texto, sem inventar");
        return dados;
      }
      const retentavel = html || resposta.status >= 500;
      if (retentavel && tentativa < 2) {
        await new Promise((r) => setTimeout(r, esperasRetry[tentativa]));
        continue;
      }
      if (ehCasaAcordando(resposta.status, html))
        throw new Error(MSG_CASA_ACORDANDO);
      if (resposta.status >= 500)
        throw new Error(erroSimplesCasa(dados.erro) ||
          "a Casa falhou agora, sem inventar resposta");
      if (resposta.status === 401 || resposta.status === 403)
        throw new Error(
          "a chave do Diamante Black não foi aceita na Casa");
      throw new Error(erroSimplesCasa(dados.erro) ||
        "a Casa recusou o pedido agora, sem inventar resposta");
    } catch (erro) {
      if (erro.name === "AbortError")
        throw new Error("o cerebro nao respondeu a tempo, pai. " +
          "A Casa pode tá acordando do sono do Render; " +
          "espera um pouco e pergunta de novo");
      // Rede caiu no meio (casa acordando pode derrubar a
      // conexao): uma nova tentativa, igual ao HTML.
      if (erro instanceof TypeError && tentativa < 2) {
        await new Promise((r) => setTimeout(r, esperasRetry[tentativa]));
        continue;
      }
      if (erro instanceof TypeError)
        throw new Error(MSG_CASA_ACORDANDO);
      throw erro;
    } finally {
      clearTimeout(relogio);
    }
  }
  throw new Error(MSG_CASA_ACORDANDO);
}
// Inventario da Casa com a mesma leitura segura: pagina de
// acordando vira recado simples na ficha, sem erro cru.
async function buscarInventarioCasa(nivel) {
  const base = process.env.CASA_TURQUESA_URL;
  const chave = process.env.DIAMANTE_BLACK_KEY;
  if (!base || !chave) return null;
  const espera = Number(process.env.CASA_DOC_TIMEOUT_MS) || 16000;
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), espera);
  try {
    const resposta = await fetch(
      base.replace(/\/+$/, "") +
        "/cliente/diamante-black/documentos?nivel=" +
        encodeURIComponent(nivel),
      {
        headers: {
          "x-diamante-black-key": chave,
          "x-diamante-nivel": nivel,
        },
        signal: controle.signal,
      });
    const { dados, html } = await lerRespostaCasa(resposta);
    if (!resposta.ok || html)
      throw new Error(ehCasaAcordando(resposta.status, html)
        ? "a Casa tá acordando do sono do Render"
        : "a Casa não respondeu o inventário agora");
    const lista = Array.isArray(dados) ? dados
      : (dados.documentos || dados.livros || dados.inventario || []);
    if (!Array.isArray(lista))
      throw new Error("a Casa respondeu o inventário sem lista");
    return lista;
  } catch (erro) {
    if (erro.name === "AbortError" || erro instanceof TypeError)
      throw new Error("a Casa tá acordando do sono do Render");
    throw erro;
  } finally {
    clearTimeout(relogio);
  }
}

// Cara do Diamante Black 2026-12-30 (pedido do pai): a
// imagem dele (a mesma do icone PWA 512) fica dentro dele.
// "Diamante Black, como vc e", "manda uma foto sua", "cade
// sua foto", "mostra sua cara", "manda a foto dele" -- do
// jeito do pai, sem frase bonita -- devolve a foto dele com
// resposta curta. Nao rouba conversa: "quem e voce" continua
// conversa com o cerebro; foto do pai continua foto do pai
// do armario; contagem de livros intacta.
function ehPedidoCaraDele(pergunta) {
  const p = limpo(pergunta);
  if (ehContagem(p) || ehPedidoAudio(p)) return false;
  // Alvo e outra pessoa/coisa: nao e a cara dele.
  if (/(foto|imagem|cara) (do|de) (pai|criador|anderson)|\bteu pai\b|\bseu pai\b|criador|anderson|louro|capa|livro/
      .test(p)) return false;
  return /\bcomo (vc|voce|tu) e\b/.test(p) ||
    /\bcomo e (sua cara|voce|vc|ele|o diamante black)\b/.test(p) ||
    /\b(foto|imagem) (sua|dele|do diamante black)\b/.test(p) ||
    /\bsua (foto|imagem|cara)\b/.test(p) ||
    /\bcara dele\b/.test(p) ||
    /\b(mostra|manda|cade|quero ver)\b.{0,20}\bcara\b/.test(p) ||
    /\bdiamante black\b.{0,30}\b(foto|imagem|cara)\b/.test(p);
}
async function responderChatCaraDele(
  armario, pergunta, nivel = "publico", historicoPassado, fotoBruta) {
  const texto = String(pergunta || "").trim().slice(0, 1000);
  if (fotoBruta || !texto || SEGREDO.test(texto) ||
      !ehPedidoCaraDele(texto))
    return responderChatFotoPai(
      armario, pergunta, nivel, historicoPassado, fotoBruta);
  const resultado = {
    resposta: nivel === "so_pai"
      ? "Sou assim, pai. 💎 Tá aí minha cara embaixo."
      : "Sou assim. 💎 Tá aí minha cara embaixo.",
    cerebro_ligado: false,
    origem_resposta: "cara_diamante_black",
    pedacos_usados: 0,
    documentos_usados: ["Diamante Black"],
    imagem: {
      url: "/cara-diamante-black.png",
      titulo: "Diamante Black",
    },
  };
  try {
    const registro = await registrarTrocaLimpa(armario, {
      pergunta: texto, resposta: resultado.resposta, nivel,
      origem: "cara_diamante_black",
    });
    resultado.historico_guardado = registro.guardada;
    resultado.historico_trocas = registro.total;
  } catch (erro) {
    resultado.historico_guardado = false;
    resultado.historico_erro = erro.message;
  }
  return resultado;
}
module.exports = { responderChat: responderChatCaraDele };

// Video 2026-12-30 (pedido do pai): video comprimido e
// guardado no armario volta quando ele pede do jeito dele:
// "manda o video do...", "cade o video...", "mostra o
// video...". Nao rouba foto do pai (sem a palavra video nao
// entra aqui), cara dele, contagem nem conversa normal.
// Pediu video e nao tem: fala honesto, sem inventar.
function ehPedidoVideo(pergunta) {
  const p = limpo(pergunta);
  if (ehContagem(p) || ehPedidoAudio(p)) return false;
  if (!/\bvideos?\b/.test(p)) return false;
  return /\b(manda|mostra|cade|quero ver|devolve|passa|envia)\b/.test(p) ||
    /\bvideos? (do|da|de|dele|seu)\b/.test(p);
}
async function responderChatVideo(
  armario, pergunta, nivel = "publico", historicoPassado, fotoBruta) {
  const texto = String(pergunta || "").trim().slice(0, 1000);
  if (fotoBruta || !texto || SEGREDO.test(texto) ||
      !ehPedidoVideo(texto))
    return responderChatCaraDele(
      armario, pergunta, nivel, historicoPassado, fotoBruta);
  const video = await armario.buscarVideo(texto, nivel);
  const resultado = video ? {
    resposta: "Achei no armário: " + video.titulo +
      ". Tá aí embaixo, aperta o play. 🎬",
    cerebro_ligado: false,
    origem_resposta: "video_armario",
    pedacos_usados: 0,
    documentos_usados: [video.titulo],
    video: { id: video.id, titulo: video.titulo },
  } : {
    resposta: "Não achei esse vídeo no armário, pai. " +
      "Manda ele pelo enviar arquivo, com título e etiqueta, " +
      "que eu comprimo, guardo e devolvo quando pedir.",
    cerebro_ligado: false,
    origem_resposta: "video_nao_achado",
    pedacos_usados: 0,
    documentos_usados: [],
  };
  try {
    const registro = await registrarTrocaLimpa(armario, {
      pergunta: texto, resposta: resultado.resposta, nivel,
      origem: resultado.origem_resposta,
    });
    resultado.historico_guardado = registro.guardada;
    resultado.historico_trocas = registro.total;
  } catch (erro) {
    resultado.historico_guardado = false;
    resultado.historico_erro = erro.message;
  }
  return resultado;
}
module.exports = { responderChat: responderChatVideo };

// Guardar foto/video pelo chat 2026-12-30 (pedido do pai,
// igual aqui na conversa com o Onix): ele manda imagem ou
// video curto junto da mensagem e, pedindo do jeito dele
// ("guarda essa foto", "salva esse video ai"), o Diamante
// Black guarda no armario de verdade e confirma com o
// titulo. Foto guarda comprimida como no enviar arquivo;
// video sobe em fatias pra espera e guarda pelo compressor
// lib/video.js, com os mesmos tetos (5 min, 200 MB de
// entrada, 10 MB guardado). Sem pedir pra guardar, foto
// continua so pra ele ver e responder, sem entrar no
// Mongo; video sem pedir e reconhecido honesto, sem fingir
// que assistiu, e fica pendente 30 min pra ele confirmar
// com um "guarda" na mensagem seguinte. Nivel so-pai,
// etiqueta foto/video + chat. Historico so com a marca
// [foto]/[video], sem midia repetida guardada nele.
const {
  guardarImagemComprimida, infoUpload, descartarUpload,
  finalizarUploadChat,
} = require("./arquivo");

function ehPedidoGuardar(pergunta) {
  const p = limpo(pergunta);
  return /\b(guarda|guardar|guardado|salva|salvar|arquiva|arquivar|grava|gravar)\b/.test(p) ||
    /\b(poe|coloca|bota|joga|manda) (isso |essa |esse )?(no|pro|para o) armario\b/.test(p) ||
    /\bdeixa guardad[oa]\b/.test(p);
}
function tituloDoPedido(pergunta, tipo) {
  const texto = String(pergunta || "").trim();
  const achado = texto.match(
    /(?:com (?:o )?nome|chama(?:ndo)?(?: de)?|t[íi]tulo(?: de|:)?|nome de)\s+["']?([^"'.!?]{2,80})/i);
  if (achado) {
    const nome = achado[1].replace(/\s+/g, " ").trim()
      .replace(/^(de|do|da)\s+/i, "");
    if (nome) return nome.slice(0, 120);
  }
  const agora = new Date();
  const dia = String(agora.getDate()).padStart(2, "0") + "/" +
    String(agora.getMonth() + 1).padStart(2, "0");
  const hora = String(agora.getHours()).padStart(2, "0") + ":" +
    String(agora.getMinutes()).padStart(2, "0");
  return (tipo === "video" ? "Vídeo do chat " : "Foto do chat ") +
    dia + " " + hora;
}
async function registrarTrocaAnexo(armario, resultado, pergunta,
    nivel, marca) {
  try {
    const registro = await registrarTrocaLimpa(armario, {
      pergunta: marca + " " + (pergunta || ""),
      resposta: resultado.resposta, nivel,
      origem: resultado.origem_resposta,
    });
    resultado.historico_guardado = registro.guardada;
    resultado.historico_trocas = registro.total;
  } catch (erro) {
    resultado.historico_guardado = false;
    resultado.historico_erro = erro.message;
  }
  return resultado;
}

// Video pendente por nivel: espera em disco temporario,
// fora do Mongo, ate o pai confirmar ou vencer 30 min.
const videosPendentes = new Map();
function chavePendente(nivel) {
  return nivel + "|" + (contextoAtual().pessoa || "");
}
function guardarPendente(nivel, uploadId, nome) {
  nivel = chavePendente(nivel);
  const antigo = videosPendentes.get(nivel);
  if (antigo && antigo.upload_id !== uploadId)
    descartarUpload(antigo.upload_id);
  videosPendentes.set(nivel, {
    upload_id: uploadId, nome, quando: Date.now(),
  });
}
function pegarPendente(nivel) {
  nivel = chavePendente(nivel);
  const pendente = videosPendentes.get(nivel);
  if (!pendente) return null;
  if (Date.now() - pendente.quando > 30 * 60 * 1000) {
    descartarUpload(pendente.upload_id);
    videosPendentes.delete(nivel);
    return null;
  }
  return pendente;
}
async function guardarVideoDoChat(armario, uploadId, pergunta, nivel) {
  const info = infoUpload(uploadId);
  if (!info) return {
    resposta: "Esse vídeo não chegou inteiro aqui, pai, " +
      "então não guardei nada. Manda de novo falando " +
      "\"guarda esse vídeo\" que eu guardo de verdade.",
    cerebro_ligado: false, origem_resposta: "video_chat_falhou",
    pedacos_usados: 0, documentos_usados: [],
  };
  const titulo = tituloDoPedido(pergunta, "video");
  let resultado;
  try {
    resultado = await finalizarUploadChat(armario, uploadId, {
      titulo, etiquetas: ["video", "chat"],
    });
  } catch (erro) {
    resultado = { erro: erro.message };
  }
  const entrou = resultado && Array.isArray(resultado.entrou)
    ? resultado.entrou.find((e) => e.tipo === "video") : null;
  if (!entrou) {
    const motivo = (resultado && resultado.pulou &&
      resultado.pulou[0] && resultado.pulou[0].motivo) ||
      (resultado && resultado.erro) || "falha sem detalhe";
    return {
      resposta: "Não consegui guardar esse vídeo, pai, " +
        "sem fingir: " + motivo,
      cerebro_ligado: false, origem_resposta: "video_chat_falhou",
      pedacos_usados: 0, documentos_usados: [],
    };
  }
  return {
    resposta: "Guardei no armário, pai. 🎬 \"" + entrou.titulo +
      "\" tá guardado comprimido (" + entrou.tamanho_antes +
      " -> " + entrou.tamanho_depois + " bytes, " +
      entrou.duracao_segundos + "s)" +
      (entrou.duplicado ? ", já estava lá e reconheci o duplicado" : "") +
      ". Tá aí embaixo, aperta o play. Quando quiser, pede " +
      "\"manda o vídeo\" com o nome que eu devolvo.",
    cerebro_ligado: false, origem_resposta: "video_guardado_chat",
    pedacos_usados: 0, documentos_usados: [entrou.titulo],
    video: { id: entrou.video_id, titulo: entrou.titulo },
    guardado: { tipo: "video", id: entrou.video_id,
      titulo: entrou.titulo },
  };
}
async function responderChatGuardarAnexo(
  armario, pergunta, nivel = "publico", historicoPassado,
  fotoBruta, anexoVideo) {
  const texto = String(pergunta || "").trim().slice(0, 1000);
  if (texto && SEGREDO.test(texto))
    return { erro: "segredo nao vai no chat nem para o cerebro" };
  const pediuGuardar = !!texto && ehPedidoGuardar(texto);
  if (nivel !== "so_pai" && (pediuGuardar || anexoVideo)) {
    return registrarTrocaAnexo(armario, {
      resposta: "Guardar no armário é só do pai, sem " +
        "parentesco. Não guardei nada, mas converso " +
        "normal contigo. 💎",
      cerebro_ligado: false,
      origem_resposta: "guardar_recusado_comum",
      pedacos_usados: 0, documentos_usados: [],
    }, texto, nivel, "[chat]");
  }

  // Video anexado nesta mensagem.
  if (anexoVideo && anexoVideo.upload_id) {
    if (pediuGuardar) {
      const resultado = await guardarVideoDoChat(
        armario, anexoVideo.upload_id, texto, nivel);
      if (videosPendentes.get(chavePendente(nivel)) &&
          videosPendentes.get(chavePendente(nivel)).upload_id === anexoVideo.upload_id)
        videosPendentes.delete(chavePendente(nivel));
      return registrarTrocaAnexo(
        armario, resultado, texto, nivel, "[video]");
    }
    const info = infoUpload(anexoVideo.upload_id);
    if (!info) return registrarTrocaAnexo(armario, {
      resposta: "Esse vídeo não chegou inteiro aqui, pai. " +
        "Manda de novo que eu recebo direito.",
      cerebro_ligado: false, origem_resposta: "video_chat_falhou",
      pedacos_usados: 0, documentos_usados: [],
    }, texto, nivel, "[video]");
    guardarPendente(nivel, anexoVideo.upload_id, info.nome);
    const mb = (info.recebido / (1024 * 1024)).toFixed(1)
      .replace(".", ",");
    return registrarTrocaAnexo(armario, {
      resposta: "Recebi o vídeo \"" + info.nome + "\" (" + mb +
        " MB), pai. 🎬 Não assisti ele inteiro aqui, sem " +
        "fingir, e ainda não guardei no armário. Quer que " +
        "eu guarde? Responde \"guarda\" que eu comprimo e " +
        "guardo de verdade.",
      cerebro_ligado: false, origem_resposta: "video_recebido_chat",
      pedacos_usados: 0, documentos_usados: [],
      video_recebido: { nome: info.nome, bytes: info.recebido },
    }, texto, nivel, "[video]");
  }

  // Confirmacao depois: "guarda" sem anexo, com video
  // pendente esperando na area de espera.
  if (pediuGuardar && !fotoBruta) {
    const pendente = pegarPendente(nivel);
    if (pendente) {
      videosPendentes.delete(chavePendente(nivel));
      const resultado = await guardarVideoDoChat(
        armario, pendente.upload_id, texto, nivel);
      return registrarTrocaAnexo(
        armario, resultado, texto, nivel, "[video]");
    }
    if (/\b(foto|imagem|video)\b/.test(limpo(texto))) {
      return registrarTrocaAnexo(armario, {
        resposta: "Manda a foto ou o vídeo junto da mensagem " +
          "falando \"guarda essa foto\" ou \"guarda esse " +
          "vídeo\", pai, que eu guardo na hora. Sem o anexo " +
          "junto eu não tenho o que guardar, sem inventar.",
        cerebro_ligado: false, origem_resposta: "guardar_sem_anexo",
        pedacos_usados: 0, documentos_usados: [],
      }, texto, nivel, "[chat]");
    }
  }

  // Foto anexada pedindo pra guardar: guarda comprimida e
  // ainda deixa ele ver/responder pelo caminho de sempre.
  if (fotoBruta && pediuGuardar) {
    const validacao = validarFoto(fotoBruta);
    if (validacao && validacao.erro) return { erro: validacao.erro };
    const titulo = tituloDoPedido(texto, "foto");
    let guardada = null, falhaGuardar = null;
    try {
      const dados = Buffer.from(
        String(fotoBruta).split(",")[1] || "", "base64");
      const r = await guardarImagemComprimida(armario, dados, {
        titulo, titulo_dado: titulo, fonte: "chat",
        etiquetas: ["foto", "chat"], origem: "chat",
        tamanho_antes: dados.length,
      });
      guardada = r;
    } catch (erro) { falhaGuardar = erro.message; }
    const resultado = await responderChatVideo(
      armario, pergunta, nivel, historicoPassado, fotoBruta);
    if (resultado.erro) return resultado;
    if (guardada) {
      resultado.resposta += "\n\nGuardei no armário, pai. 📸 \"" +
        guardada.imagem.titulo + "\" tá guardada comprimida (" +
        guardada.tamanho_depois + " bytes)" +
        (guardada.duplicado
          ? ", já estava lá e reconheci o duplicado" : "") +
        ". Quando quiser, pede a foto pelo nome que eu devolvo.";
      resultado.guardado = { tipo: "foto",
        id: guardada.imagem.id, titulo: guardada.imagem.titulo };
      resultado.imagem = { id: guardada.imagem.id,
        titulo: guardada.imagem.titulo };
    } else {
      resultado.resposta += "\n\nNão consegui guardar essa " +
        "foto, pai, sem fingir: " + falhaGuardar;
    }
    return resultado;
  }

  return responderChatVideo(
    armario, pergunta, nivel, historicoPassado, fotoBruta);
}
module.exports = { responderChat: responderChatGuardarAnexo };

// Velocidade WhatsApp 2026-12-30 (ordem do pai): prova real
// levou ~40s. Onde ia o tempo: busca no armario e historico
// em serie (duas idas ao Mongo), contexto de ate 6 trechos
// de 2.000 + historico de 10 trocas inteiras pesando na
// chamada a Casa, e registro da troca esperado antes de
// responder. Caminho rapido so pro WhatsApp, sem perder
// memoria: busca e historico em paralelo, contexto enxuto
// (3 trechos de 600), historico das 4 ultimas trocas
// cortadas, registro da troca em segundo plano. Saudacao e
// identidade nao varrem o armario. Contagem/foto/cara/
// video/guardar seguem pelo caminho completo de sempre.
// Espera humana e fila serial ficam no lib/whatsapp.js.
function ehPapoSemArmario(texto) {
  const t = limpo(texto);
  return /^(diamante black[, ]*)?(oi|ola|e ai|salve|bom dia|boa tarde|boa noite|tudo bem|como (vc|voce) (ta|esta)|quem e (teu|seu) pai|quem e voce|quem e vc|seu nome|teu nome)\b/.test(t);
}
async function responderWhatsAppRapido(
  armario, pergunta, nivel = "publico", contextoCanal) {
  const inicio = Date.now();
  const texto = String(pergunta || "").trim().slice(0, 1000);
  if (!texto) return { erro: "pergunta vazia" };
  if (SEGREDO.test(texto))
    return { erro: "segredo nao vai no chat nem para o cerebro" };
  // Citado e contexto pro cerebro, nao gatilho de midia:
  // especial se decide na fala dele, sem o prefixo citado.
  const falaDele = texto.replace(/^\[citando: "[^"]*"\]\s*/, "");
  const especial = ehContagem(falaDele) ||
    ehPedidoImagem(falaDele) ||
    ehPedidoCaraDele(falaDele) || ehPedidoFotoDoPai(falaDele) ||
    ehPedidoVideo(falaDele) || ehPedidoGuardar(falaDele);
  if (especial) {
    const resultado = await responderChatGuardarAnexo(
      armario, texto, nivel);
    resultado.tempos = { busca_ms: 0,
      cerebro_ms: Date.now() - inicio, caminho: "completo" };
    return resultado;
  }
  const tBusca = Date.now();
  const [busca, guardadas] = await Promise.all([
    ehPapoSemArmario(texto)
      ? Promise.resolve({ achados: [] })
      : armario.buscarInteiro(texto, nivel, 3)
          .catch(() => ({ achados: [] })),
    armario.historicoChat(nivel).catch(() => []),
  ]);
  const buscaMs = Date.now() - tBusca;
  const achados = (busca && busca.achados) || [];
  const trechos = achados.slice(0, 3).map((a) => ({
    titulo: a.titulo,
    trecho: String(a.trecho || "").slice(0, 600),
    ordem: a.ordem, nivel: a.nivel,
  }));
  const historico = (guardadas || []).slice(-4).map((t) => ({
    pergunta: String(t.pergunta || "").slice(0, 300),
    resposta: String(t.resposta || "").slice(0, 300),
  }));
  const reserva = {
    pedacos_usados: trechos.length,
    documentos_usados: [...new Set(trechos.map((t) => t.titulo))],
  };
  const tCerebro = Date.now();
  let resultado = null, falha = null;
  try {
    // Contexto de canal (prova do pai 2026-12-30): no
    // privado do WhatsApp quem fala E o pai, dono e
    // mestre, mesmo falando "ele" em terceira pessoa.
    // Sem numero no texto; busca e especial usam a
    // pergunta limpa, so a chamada ao cerebro leva o
    // contexto.
    const mensagemCasa = contextoCanal &&
        contextoCanal.canal === "whatsapp"
      ? "[contexto: WhatsApp " + (contextoCanal.onde || "privado") +
        ", " + contextoQuemFala(nivel, contextoCanal) + "] " + texto
      : texto;
    const dados = await chamarCerebroCasa(
      mensagemCasa, trechos, nivel, historico);
    if (dados) resultado = respostaDoCerebro(dados, reserva);
  } catch (erro) { falha = erro.message; }
  const cerebroMs = Date.now() - tCerebro;
  if (!resultado) {
    resultado = {
      ...reserva, cerebro_ligado: false, pesquisa: null,
      resposta: achados.length
        ? (falha
            ? "O cérebro da Casa falhou agora (" + falha + "). "
            : "Ainda sem cérebro ligado aqui. ") +
          "Estes são os trechos do armário:\n\n" +
          achados.map((a, i) => (i + 1) + ". De " +
            nomeBonito(a.titulo) + ": " +
            String(a.trecho).replace(/\s+/g, " ").trim()
              .slice(0, 600)).join("\n\n")
        : "Pai, travei aqui e não consegui pensar agora" +
          (falha ? " (" + falha + ")" : "") +
          ". Manda de novo daqui a pouco. 💎",
    };
  }
  resultado.tempos = { busca_ms: buscaMs,
    cerebro_ms: cerebroMs, caminho: "rapido" };
  // Registro da troca em segundo plano: guardar nao pode
  // segurar a resposta no WhatsApp. Erro nao some: fica
  // marcado no resultado quando der tempo de ver.
  // Com historico segurado, quem grava e a camada final
  // (uma vez, resposta final), tambem em segundo plano.
  if (!contextoAtual().segurarHistorico)
  registrarTrocaLimpa(armario, {
    pergunta: texto, resposta: resultado.resposta, nivel,
    origem: resultado.cerebro_ligado
      ? "cerebro_casa" : "fallback_honesto",
  }).then((registro) => {
    resultado.historico_guardado = registro.guardada;
    resultado.historico_trocas = registro.total;
  }).catch((erro) => {
    resultado.historico_guardado = false;
    resultado.historico_erro = erro.message;
  });
  return resultado;
}
module.exports = { responderChat: responderChatGuardarAnexo,
  responderWhatsAppRapido };

// Legenda com alma 2026-12-30 (ordem do pai, prova real:
// ele pediu "Manda um video de vc?" e veio "Achei no
// armario: Diamante Black eu sou esse.."). Nada de frase
// programada/vazia nem falar de armario na legenda. A
// legenda vem da personalidade/alma dele via cerebro da
// Casa, variando do jeito dele ("esse video sou eu o
// gostosao", "sou eu brilhando muito"). Teto curto e uma
// tentativa so: legenda nao segura a midia. Cerebro
// falhou, demorou ou falou de armario: fallback minimo
// honesto, sem titulo cortado nem nivel interno.
function legendaFallback(resultado, nivel) {
  const origem = resultado.origem_resposta || "";
  const titulo = limpo((resultado.video &&
    resultado.video.titulo) || (resultado.imagem &&
    resultado.imagem.titulo) || "");
  const dele = origem === "cara_diamante_black" ||
    /diamante black|rei do pedaco/.test(titulo);
  if (dele)
    return nivel === "so_pai" ? "Sou eu, pai 💎" : "Sou eu 💎";
  return nivel === "so_pai" ? "Tá aí, pai 📸" : "Tá aí 📸";
}
function limparLegendaAlma(texto) {
  const limpa = String(texto || "")
    .split(/\n+/).map((l) => l.trim()).filter(Boolean)[0] || "";
  const curta = limpa.replace(/^["“]|["”]$/g, "")
    .replace(/\s+/g, " ").trim().slice(0, 180);
  if (!curta || /arm[aá]rio/i.test(curta) ||
      /achei no/i.test(curta) || SEGREDO.test(curta))
    return null;
  return curta;
}
async function pedirLegendaAoCerebro(resultado, pergunta, nivel) {
  const base = process.env.CASA_TURQUESA_URL;
  const chave = process.env.DIAMANTE_BLACK_KEY;
  if (!base || !chave) return null;
  const caminho = process.env.CASA_CHAT_CAMINHO ||
    "/cliente/diamante-black/conversar";
  const tipo = resultado.video ? "vídeo" : "foto";
  const midia = resultado.video || resultado.imagem || {};
  const tituloInterno = String(midia.titulo || "").slice(0, 120);
  const etiquetas = (midia.etiquetas || []).join(", ")
    .slice(0, 120);
  const mensagem = "[contexto: " +
    (nivel === "so_pai"
      ? "quem pediu é o pai, dono e mestre, no privado"
      : "pedido de mídia de usuario comum, sem " +
        "parentesco; nunca chame ele de pai") +
    "] Você vai mandar agora um(a) " + tipo +
    " que ele pediu: \"" + String(pergunta || "").slice(0, 200) +
    "\". Título interno (só contexto, não repita se tiver " +
    "cortado/estranho): \"" + tituloInterno + "\"" +
    (etiquetas ? ". Etiquetas internas: " + etiquetas : "") +
    ". Responde SÓ a legenda curta que vai junto da mídia, " +
    "na sua personalidade/alma, descolado do seu jeito, " +
    "variando sempre, sem molde repetido. Se a mídia é " +
    "você, fala de você com presença (tipo: esse vídeo " +
    "sou eu o gostosão; sou eu brilhando muito). Se é o " +
    "pai ou outra coisa, fala dela com respeito e carinho. " +
    "NUNCA fale de armário, de onde achou, de sistema, " +
    "de nível nem de título cortado. Uma frase só, " +
    "no máximo 1 emoji.";
  const teto = Number(process.env.LEGENDA_CEREBRO_MS) || 10000;
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), teto);
  try {
    const resposta = await Promise.race([
      fetch(base.replace(/\/+$/, "") + caminho, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-diamante-black-key": chave,
        },
        body: JSON.stringify({
          mensagem, nivel, contexto_onix: [], historico: [],
        }),
        signal: controle.signal,
      }),
      new Promise((_, rejeita) => setTimeout(
        () => rejeita(new Error("legenda demorou")), teto)),
    ]);
    const { dados, html } = await lerRespostaCasa(resposta);
    if (!resposta.ok || html || dados.ok === false)
      return null;
    return limparLegendaAlma(dados.resposta);
  } catch {
    return null;
  } finally {
    clearTimeout(relogio);
  }
}
async function responderChatLegendaAlma(
  armario, pergunta, nivel = "publico", historicoPassado,
  fotoBruta, anexoVideo) {
  const resultado = await responderChatGuardarAnexo(
    armario, pergunta, nivel, historicoPassado, fotoBruta,
    anexoVideo);
  if (!resultado || resultado.erro) return resultado;
  if (resultado.origem_resposta === "video_nao_achado") {
    resultado.resposta = "Não achei esse vídeo aqui, pai. " +
      "Manda ele pelo enviar arquivo, com título e " +
      "etiqueta, que eu guardo e devolvo quando pedir.";
    return resultado;
  }
  const temMidia = Boolean(resultado.imagem || resultado.video);
  const legendaProgramada = /achei no arm[aá]rio/i
    .test(resultado.resposta || "") ||
    resultado.origem_resposta === "cara_diamante_black";
  if (!temMidia || !legendaProgramada) return resultado;
  const legenda = await pedirLegendaAoCerebro(
    resultado, pergunta, nivel);
  resultado.resposta = legenda ||
    legendaFallback(resultado, nivel);
  resultado.cerebro_ligado = Boolean(legenda);
  resultado.legenda_alma = Boolean(legenda);
  return resultado;
}
// WhatsApp usa o mesmo caminho: especial (foto/cara/video)
// passa pela legenda com alma; conversa segue rapida.
async function responderWhatsAppLegendaAlma(
  armario, pergunta, nivel = "publico", contextoCanal) {
  const texto = String(pergunta || "");
  const falaDele = texto.replace(/^\[citando: "[^"]*"\]\s*/, "");
  const especialMidia = ehPedidoImagem(falaDele) ||
    ehPedidoCaraDele(falaDele) ||
    ehPedidoFotoDoPai(falaDele) || ehPedidoVideo(falaDele);
  if (!especialMidia)
    return responderWhatsAppRapido(
      armario, pergunta, nivel, contextoCanal);
  const inicio = Date.now();
  const resultado = await responderChatLegendaAlma(
    armario, texto, nivel);
  resultado.tempos = { busca_ms: 0,
    cerebro_ms: Date.now() - inicio, caminho: "completo" };
  return resultado;
}
module.exports = { responderChat: responderChatLegendaAlma,
  responderWhatsAppRapido: responderWhatsAppLegendaAlma };

// Historico pedido pelo pai 2026-12-30 (prova real: ele
// mandou no WhatsApp "Mim manda oq vc tem no seu historico
// ai !" e nao veio resposta). Pedido de historico do jeito
// dele tem caminho proprio, sem depender do cerebro:
// resumo curto das ultimas trocas guardadas (quantas tem e
// os assuntos), so no nivel so-pai (privado do dono), sem
// numero, sem segredo e sem despejar texto cru gigante.
// Historico vazio: honesto, sem inventar conversa.
function ehPedidoHistorico(pergunta) {
  const p = limpo(pergunta)
    .replace(/^\[citando: "[^"]*"\]\s*/, "");
  if (/\bhistorico\b/.test(p) &&
      /\b(manda|mostra|passa|quero|qual|o que|oq|tem|ve|ver)\b/.test(p))
    return true;
  if (/\bo que (a gente|nos|vc e eu|voce e eu) (conversou|falou|conversamos|falamos)\b/.test(p))
    return true;
  if (/\b(ultimas|ultimos) (conversas|trocas|mensagens)\b/.test(p))
    return true;
  return false;
}
function assuntoCurto(pergunta) {
  return String(pergunta || "")
    .replace(/^\[citando: "[^"]*"\]\s*/, "")
    .replace(/^\[(foto|video|chat)\]\s*/, "")
    .replace(/\s+/g, " ").trim().slice(0, 80);
}
async function responderPedidoHistorico(armario, pergunta, nivel) {
  // Cada um ve so o proprio historico: pai o dele,
  // comum o dele, sem misturar e sem vazar.
  const pessoa = contextoAtual().pessoa ||
    (nivel === "so_pai" ? "pai" : null);
  let resposta;
  if (!pessoa) {
    resposta = "Histórico só mostro pra quem conversou " +
      "comigo, no privado dele. 💎";
  } else {
    let trocas = [];
    try {
      trocas = await armario.historicoChat(nivel, pessoa);
    } catch { trocas = []; }
    const voc = nivel === "so_pai" ? "Pai, " : "";
    if (!trocas.length) {
      resposta = voc + "meu histórico tá vazio aqui, sem " +
        "fingir: nenhuma troca guardada ainda. Conversa " +
        "comigo que eu vou lembrando das últimas. 💎";
      if (!voc) resposta = resposta[0].toUpperCase() +
        resposta.slice(1);
    } else {
      const ultimas = trocas.slice(-5);
      resposta = voc + "tenho " + trocas.length +
        " troca(s) guardada(s) da nossa conversa. " +
        "As últimas foram sobre:\n" +
        ultimas.map((t, i) =>
          (i + 1) + ". \"" + assuntoCurto(t.pergunta) + "\"")
          .join("\n") +
        "\nQuer que eu aprofunde alguma, é só chamar. 💎";
      if (!voc) resposta = resposta[0].toUpperCase() +
        resposta.slice(1);
    }
  }
  const resultado = {
    resposta, cerebro_ligado: false,
    origem_resposta: "historico_resumo",
    pedacos_usados: 0, documentos_usados: [],
  };
  try {
    const registro = await registrarTrocaLimpa(armario, {
      pergunta, resposta, nivel,
      origem: resultado.origem_resposta,
    });
    resultado.historico_guardado = registro.guardada;
    resultado.historico_trocas = registro.total;
  } catch (erro) {
    resultado.historico_guardado = false;
    resultado.historico_erro = erro.message;
  }
  return resultado;
}
async function responderChatHistoricoPedido(
  armario, pergunta, nivel = "publico", historicoPassado,
  fotoBruta, anexoVideo) {
  const texto = String(pergunta || "").trim().slice(0, 1000);
  if (!fotoBruta && !anexoVideo && texto &&
      !etiquetador.ehReacao(texto) &&
      !SEGREDO.test(texto) && ehPedidoHistorico(texto))
    return responderPedidoHistorico(armario, texto, nivel);
  return responderChatLegendaAlma(
    armario, pergunta, nivel, historicoPassado, fotoBruta,
    anexoVideo);
}
async function responderWhatsAppHistoricoPedido(
  armario, pergunta, nivel = "publico", contextoCanal) {
  const texto = String(pergunta || "").trim().slice(0, 1000);
  if (texto && !SEGREDO.test(texto) &&
      ehPedidoHistorico(texto)) {
    const inicio = Date.now();
    const resultado = await responderPedidoHistorico(
      armario, texto, nivel);
    resultado.tempos = { busca_ms: 0,
      cerebro_ms: Date.now() - inicio, caminho: "historico" };
    return resultado;
  }
  return responderWhatsAppLegendaAlma(
    armario, pergunta, nivel, contextoCanal);
}
module.exports = { responderChat: responderChatHistoricoPedido,
  responderWhatsAppRapido: responderWhatsAppHistoricoPedido,
  ehPedidoHistorico };

// Contagem 3+2=5 / origem certa 2026-12-30 (prova do pai):
// ele colocou O Pequeno Principe, o marcador subiu de 2
// pra 3, total esperado 5 (3 num armario + 2 na Turquesa),
// mas a resposta contou 4 e, perguntado "Da Turquesa sao
// quantos", o cerebro inventou origem (so Orgulho vindo
// dela). Causas achadas no codigo: (1) essa pergunta nao
// tinha a palavra livro/documento, nao caia na contagem
// deterministica e ia pro cerebro; (2) livro da Casa sem
// formato/etiqueta na ficha sumia da classificacao;
// (3) deduplicacao por titulo-subconjunto podia engolir
// livro novo de titulo parecido; (4) inventario da Casa
// pedido so no nivel so_pai pode deixar fora livro
// guardado em familia/publico se a Casa filtrar nivel
// exato. Conserto so acrescentando (redefinicoes abaixo
// vencem as anteriores): contagem mostra total + quantos
// de cada armario com nomes e origem certa; PDF/etiqueta
// livro nunca some; um lado sem responder avisa honesto.
function etiquetasDe(doc) {
  const bruto = doc.etiquetas || doc.tags || doc.etiqueta || [];
  const lista = Array.isArray(bruto) ? bruto
    : String(bruto).split(/[,;]/);
  return lista.map((e) => limpo(e)).filter(Boolean);
}
function temEtiquetaLivro(doc) {
  return etiquetasDe(doc).includes("livro");
}
function ehLivro(doc) {
  if (temEtiquetaLivro(doc)) return true;
  if (ehDocumentoRegras(doc)) return false;
  const tipo = limpo([doc.formato, doc.tipo, doc.categoria,
    doc.extensao, doc.mime].filter(Boolean).join(" "));
  if (/(^| )(pdf|epub|livro)( |$)/.test(tipo) ||
      tipo.includes("application/pdf") ||
      tipo.includes("application/epub")) return true;
  const nome = String(doc.fonte || doc.titulo || "");
  if (/\.(pdf|epub)$/i.test(nome)) return true;
  // Ficha da Casa pode vir sem formato/etiqueta: documento
  // grande em pedacos/caracteres e livro, nao anotacao.
  const pedacos = Number(doc.quantidade_pedacos ||
    doc.pedacos || 0);
  const caracteres = Number(doc.total_caracteres ||
    doc.caracteres || 0);
  return pedacos >= 10 || caracteres >= 20000;
}
function ehLivroConjunto(doc) {
  return ehLivro(doc);
}
function ehContagem(pergunta) {
  const p = limpo(pergunta);
  const quantos = /(quanto|quantos|quantas|quais|lista|listar|nomes)/.test(p);
  if (!quantos) return false;
  return /(livro|documento|arquivo|armario|turquesa|estoque)/.test(p);
}
async function buscarInventarioCasaNivel(nivel) {
  const base = process.env.CASA_TURQUESA_URL;
  const chave = process.env.DIAMANTE_BLACK_KEY;
  if (!base || !chave) return null;
  const espera = Number(process.env.CASA_DOC_TIMEOUT_MS) || 16000;
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), espera);
  try {
    const resposta = await fetch(
      base.replace(/\/+$/, "") +
        "/cliente/diamante-black/documentos?nivel=" +
        encodeURIComponent(nivel),
      {
        headers: {
          "x-diamante-black-key": chave,
          "x-diamante-nivel": nivel,
        },
        signal: controle.signal,
      });
    if (!resposta.ok)
      throw new Error("Casa respondeu " + resposta.status);
    const dados = await resposta.json().catch(() => ({}));
    const lista = Array.isArray(dados) ? dados
      : (dados.documentos || dados.livros ||
        dados.inventario || []);
    if (!Array.isArray(lista)) throw new Error("Casa sem lista");
    return lista;
  } finally {
    clearTimeout(relogio);
  }
}
async function buscarInventarioCasa(nivel) {
  // Quem pergunta e o pai (so_pai): junta os niveis que ele
  // alcanca, pra livro guardado em familia/publico nao
  // sumir se a Casa filtrar nivel exato. Nivel menor
  // continua so no nivel dele, sem vazar so_pai.
  if (nivel !== "so_pai")
    return buscarInventarioCasaNivel(nivel);
  const listas = await Promise.all([
    buscarInventarioCasaNivel("so_pai"),
    buscarInventarioCasaNivel("familia")
      .catch(() => []),
    buscarInventarioCasaNivel("publico")
      .catch(() => []),
  ]);
  if (!listas[0]) return null;
  const vistos = new Set();
  const juntos = [];
  for (const lista of listas) {
    for (const doc of lista || []) {
      const chave = chaveTitulo(nomeBonito(doc.titulo)) +
        "|" + limpo(doc.fonte || "");
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      juntos.push(doc);
    }
  }
  return juntos;
}
async function inventarioConjuntoDados(docs, nivel) {
  let daCasa = null, falhaCasa = null;
  try { daCasa = await buscarInventarioCasa(nivel); }
  catch (erro) { falhaCasa = erro.message; }
  // Dedup so por titulo EXATO normalizado: titulo parecido
  // ou subconjunto nao engole livro novo. Mesmo livro nos
  // dois lados conta uma vez no total, com as duas origens.
  const juntos = [];
  const entrar = (doc, origem) => {
    const nome = nomeBonito(doc.titulo);
    const chave = chaveTitulo(nome);
    const atual = juntos.find((d) => d.chave === chave);
    if (atual) {
      if (!atual.origens.includes(origem))
        atual.origens.push(origem);
      atual.livro = atual.livro || ehLivroConjunto(doc);
    } else {
      juntos.push({
        nome, chave, origens: [origem],
        livro: ehLivroConjunto(doc),
      });
    }
  };
  if (daCasa) for (const doc of daCasa) entrar(doc, "Casa");
  for (const doc of docs) entrar(doc, "Ônix");
  const porOrigem = (origem, soLivros) => juntos.filter(
    (d) => d.origens.includes(origem) &&
      (!soLivros || d.livro));
  return {
    todos: juntos,
    livros: juntos.filter((d) => d.livro),
    livrosCasa: porOrigem("Casa", true),
    livrosOnix: porOrigem("Ônix", true),
    docsCasa: porOrigem("Casa", false),
    docsOnix: porOrigem("Ônix", false),
    casaRespondeu: !!daCasa,
    falhaCasa,
  };
}
async function responderContagemDeterministica(
  armario, pergunta, nivel) {
  const docs = await armario.documentosPorNivel(nivel);
  const p = limpo(pergunta);
  const querLivros = /livro/.test(p) ||
    !/(documento|arquivo)/.test(p);
  const inv = await inventarioConjuntoDados(docs, nivel);
  const escolhidos = querLivros ? inv.livros : inv.todos;
  const daqui = querLivros ? inv.livrosOnix : inv.docsOnix;
  const deLa = querLivros ? inv.livrosCasa : inv.docsCasa;
  const rotulo = querLivros
    ? (escolhidos.length === 1 ? "livro" : "livros")
    : (escolhidos.length === 1 ? "documento" : "documentos");
  let resposta;
  if (inv.casaRespondeu) {
    resposta = numeroFalado(escolhidos.length) + " " +
      rotulo + ", pai" + (escolhidos.length
        ? ": " + listarNomes(escolhidos) + "."
        : " nos dois armários.") +
      " Aqui no meu armário são " + daqui.length +
      (daqui.length ? " (" + listarNomes(daqui) + ")" : "") +
      " e na Turquesa são " + deLa.length +
      (deLa.length ? " (" + listarNomes(deLa) + ")" : "") +
      ".";
  } else {
    resposta = numeroFalado(escolhidos.length) + " " +
      rotulo + " aqui no meu armário, pai" +
      (escolhidos.length
        ? ": " + listarNomes(escolhidos) + "."
        : ".") +
      " O armário da Turquesa não respondeu agora" +
      (inv.falhaCasa ? " (" + inv.falhaCasa + ")" : "") +
      ", então essa conta é só daqui, sem inventar o resto.";
  }
  return {
    resposta,
    cerebro_ligado: false,
    origem_resposta: inv.casaRespondeu
      ? "inventario_conjunto" : "inventario_local",
    pedacos_usados: 0,
    documentos_usados: escolhidos.map((d) => d.nome),
    total_armario_onix: daqui.length,
    total_armario_casa: inv.casaRespondeu ? deLa.length : null,
    total_conjunto: escolhidos.length,
    inventario: {
      total_documentos: inv.todos.length,
      total_livros: inv.livros.length,
      livros_onix: inv.livrosOnix.length,
      livros_casa: inv.casaRespondeu
        ? inv.livrosCasa.length : null,
      casa_respondeu: inv.casaRespondeu,
      livros: inv.livros.map((d) => ({
        nome: d.nome, origens: d.origens,
      })),
      documentos: inv.todos.map((d) => ({
        nome: d.nome, origens: d.origens, livro: d.livro,
      })),
    },
  };
}

// Contagem organizada (pedido do pai, 2026-12-30): a
// resposta veio "batalhada", tudo amontoado numa linha
// so, e "Tudo Sobre o Oficial e Os Projetos" contou
// como livro. Ele nao e IA pra entender aquilo: quer
// emoji, espaco, pular linha, um livro por linha,
// separado por armario. Documento de regras/projetos
// nunca e livro, mesmo PDF ou etiqueta livro. So
// acrescentando: redefinicoes abaixo vencem as de cima,
// nada apagado, o guardado no banco nao muda.
function ehDocumentoRegras(doc) {
  const texto = limpo([doc.titulo, doc.fonte,
    ...(Array.isArray(doc.etiquetas) ? doc.etiquetas : [])]
    .filter(Boolean).join(" "));
  return /(^| )regras?( |$)/.test(texto) ||
    texto.includes("detalhe dos projetos") ||
    texto.includes("detalhes dos projetos") ||
    texto.includes("tudo sobre o oficial") ||
    texto.includes("oficial e os projetos") ||
    texto.includes("oficial e detalhe");
}
function ehLivro(doc) {
  // Regras/projetos primeiro: nem etiqueta livro salva.
  if (ehDocumentoRegras(doc)) return false;
  if (temEtiquetaLivro(doc)) return true;
  const tipo = limpo([doc.formato, doc.tipo, doc.categoria,
    doc.extensao, doc.mime].filter(Boolean).join(" "));
  if (/(^| )(pdf|epub|livro)( |$)/.test(tipo) ||
      tipo.includes("application/pdf") ||
      tipo.includes("application/epub")) return true;
  const nome = String(doc.fonte || doc.titulo || "");
  if (/\.(pdf|epub)$/i.test(nome)) return true;
  const pedacos = Number(doc.quantidade_pedacos ||
    doc.pedacos || 0);
  const caracteres = Number(doc.total_caracteres ||
    doc.caracteres || 0);
  return pedacos >= 10 || caracteres >= 20000;
}
function nomeBonito(titulo) {
  // Limpa so a EXIBICAO: acento quebrado no titulo
  // guardado ("Pr Ncipe", "Exup Ry") volta inteiro na
  // tela; o que ta no banco continua como entrou.
  const base = String(titulo || "sem titulo")
    .replace(/\.(pdf|epub|txt|md|json|csv|zip)$/i, "")
    .replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim()
    .replace(/\bPr\s+Ncipe\b/gi, "Príncipe")
    .replace(/\bPrincipe\b/gi, "Príncipe")
    .replace(/\bExup\s+Ry\b/gi, "Exupéry")
    .replace(/\bExupery\b/gi, "Exupéry")
    .replace(/\bVerao\b/gi, "Verão")
    .replace(/\bSaint\s+Exupéry\b/gi, "Saint-Exupéry");
  const minusculas = ["de", "do", "da", "dos", "das",
    "e", "o", "a"];
  return base.split(" ").map((palavra, i) => {
    const limpa = limpo(palavra);
    if (i > 0 && minusculas.includes(limpa)) return limpa;
    if (palavra.length > 1 &&
        palavra === palavra.toUpperCase()) return palavra;
    return palavra.charAt(0).toUpperCase() +
      palavra.slice(1);
  }).join(" ");
}
function secaoContagem(emoji, titulo, lista, inicio) {
  const linhas = [emoji + " " + titulo + ":"];
  if (!lista.length) linhas.push("nenhum ainda");
  lista.forEach((d, i) =>
    linhas.push((inicio + i) + ". " + d.nome));
  return linhas.join("\n");
}
async function responderContagemDeterministica(
  armario, pergunta, nivel) {
  const docs = await armario.documentosPorNivel(nivel);
  const p = limpo(pergunta);
  const querLivros = /livro/.test(p) ||
    !/(documento|arquivo)/.test(p);
  const inv = await inventarioConjuntoDados(docs, nivel);
  const escolhidos = querLivros ? inv.livros : inv.todos;
  const daqui = querLivros ? inv.livrosOnix : inv.docsOnix;
  const deLa = querLivros ? inv.livrosCasa : inv.docsCasa;
  const rotulo = querLivros
    ? (escolhidos.length === 1 ? "livro" : "livros")
    : (escolhidos.length === 1
      ? "documento" : "documentos");
  const icone = querLivros ? "📚" : "📄";
  let resposta;
  if (inv.casaRespondeu) {
    resposta = icone + " " + escolhidos.length + " " +
      rotulo + " no total, pai:\n\n" +
      secaoContagem("🏠",
        "Aqui no meu armário são " + daqui.length,
        daqui, 1) +
      "\n\n" +
      secaoContagem("💎",
        "E na Turquesa são " + deLa.length,
        deLa, daqui.length + 1);
  } else {
    resposta = icone + " " + escolhidos.length + " " +
      rotulo + " aqui no meu armário, pai:\n\n" +
      secaoContagem("🏠",
        "Aqui no meu armário são " + daqui.length,
        daqui, 1) +
      "\n\n⚠️ O armário da Turquesa não respondeu agora" +
      (inv.falhaCasa ? " (" + inv.falhaCasa + ")" : "") +
      ", então essa conta é só daqui, " +
      "sem inventar o resto.";
  }
  return {
    resposta,
    cerebro_ligado: false,
    origem_resposta: inv.casaRespondeu
      ? "inventario_conjunto" : "inventario_local",
    pedacos_usados: 0,
    documentos_usados: escolhidos.map((d) => d.nome),
    total_armario_onix: daqui.length,
    total_armario_casa: inv.casaRespondeu
      ? deLa.length : null,
    total_conjunto: escolhidos.length,
    inventario: {
      total_documentos: inv.todos.length,
      total_livros: inv.livros.length,
      livros_onix: inv.livrosOnix.length,
      livros_casa: inv.casaRespondeu
        ? inv.livrosCasa.length : null,
      casa_respondeu: inv.casaRespondeu,
      livros: inv.livros.map((d) => ({
        nome: d.nome, origens: d.origens,
      })),
      documentos: inv.todos.map((d) => ({
        nome: d.nome, origens: d.origens, livro: d.livro,
      })),
    },
  };
}

// Pergunta de genero 2026-12-30 (prova do pai no zap):
// "Qual livro de comedia vc tem ai?" e o cerebro
// respondeu que nao tinha nenhum com esse rotulo,
// dizendo que Sonho de Uma Noite de Verao "tem suas
// comedias, mas e peca". Sonho E comedia. Genero nao
// pode depender do cerebro inventar rotulo: caminho
// proprio com inventario conjunto + genero conhecido
// dos livros do armario (mapa por titulo) + etiqueta
// de genero quando houver. Resposta organizada, um
// por linha, separado por armario. Sem livro do
// genero: honesto, listando o que tem por genero,
// sem inventar. So acrescentando: redefinicoes e
// embrulhos abaixo vencem os de cima, nada apagado.
const GENEROS_CONHECIDOS = [
  { genero: "comedia", rotulo: "comédia", emoji: "🎭",
    apelidos: ["comedia", "engracado", "humor"] },
  { genero: "terror", rotulo: "terror", emoji: "🧛",
    apelidos: ["terror", "horror", "medo", "assustador"] },
  { genero: "drama", rotulo: "drama", emoji: "🎬",
    apelidos: ["drama", "dramatico"] },
  { genero: "romance", rotulo: "romance", emoji: "💘",
    apelidos: ["romance", "amor"] },
  { genero: "aventura", rotulo: "aventura", emoji: "🧭",
    apelidos: ["aventura"] },
  { genero: "fantasia", rotulo: "fantasia", emoji: "🧚",
    apelidos: ["fantasia", "magia"] },
  { genero: "fabula", rotulo: "fábula", emoji: "🦊",
    apelidos: ["fabula", "infantil"] },
  { genero: "suspense", rotulo: "suspense", emoji: "😱",
    apelidos: ["suspense"] },
  { genero: "misterio", rotulo: "mistério", emoji: "🔎",
    apelidos: ["misterio", "policial", "detetive"] },
  { genero: "ficcao", rotulo: "ficção", emoji: "🚀",
    apelidos: ["ficcao", "ficcao cientifica"] },
  { genero: "poesia", rotulo: "poesia", emoji: "✒️",
    apelidos: ["poesia", "poema", "poemas"] },
  { genero: "teatro", rotulo: "teatro/peça", emoji: "🎭",
    apelidos: ["teatro", "peca"] },
];
const GENERO_POR_TITULO = [
  ["sonho de uma noite de verao", ["comedia", "fantasia"]],
  ["dracula", ["terror"]],
  ["crime e castigo", ["drama"]],
  ["orgulho e preconceito", ["romance"]],
  ["odisseia", ["aventura"]],
  ["dom quixote", ["comedia", "aventura"]],
  ["pequeno principe", ["fabula"]],
];
function generoInfo(genero) {
  return GENEROS_CONHECIDOS.find((g) => g.genero === genero) ||
    { genero, rotulo: genero, emoji: "📚" };
}
function generosDoLivro(doc) {
  const achados = new Set();
  const titulo = limpo(nomeBonito(doc.nome || doc.titulo));
  for (const [trecho, generos] of GENERO_POR_TITULO)
    if (titulo.includes(trecho))
      for (const g of generos) achados.add(g);
  for (const etiqueta of etiquetasDe(doc))
    for (const info of GENEROS_CONHECIDOS)
      if (info.apelidos.includes(etiqueta))
        achados.add(info.genero);
  return [...achados];
}
function generoPedido(pergunta) {
  const p = limpo(pergunta)
    .replace(/^\[citando: "[^"]*"\]\s*/, "");
  // "Qual livro de comedia vc tem ai?" do jeito do pai:
  // genero + livro/armario/tem, sem exigir frase bonita.
  if (!/(livro|armario|estoque)/.test(p) &&
      !/\btem\b.*\b(de|pra|para)\b/.test(p)) return null;
  if (!/(qual|quais|tem|tens|existe|algum|alguma|manda|indica|recomenda|sugere|quero|procura|acha)/.test(p))
    return null;
  // "esse livro e comedia ou terror?" e sobre um livro
  // apontado, nao inventario: nao rouba a conversa.
  if (/\b(esse|este|essa|esta) livro (e|eh)\b/.test(p))
    return null;
  for (const info of GENEROS_CONHECIDOS)
    for (const apelido of info.apelidos)
      if (new RegExp("(^| )" + apelido + "( |$)").test(p))
        return info.genero;
  return null;
}
function ehPerguntaGenero(pergunta) {
  return Boolean(generoPedido(pergunta));
}
// Inventario conjunto guardando etiquetas (pra genero
// por etiqueta valer dos dois lados), resto igual:
// dedup por titulo exato, origem certa, Casa sem
// responder avisa honesto.
async function inventarioConjuntoDados(docs, nivel) {
  let daCasa = null, falhaCasa = null;
  try { daCasa = await buscarInventarioCasa(nivel); }
  catch (erro) { falhaCasa = erro.message; }
  const juntos = [];
  const entrar = (doc, origem) => {
    const nome = nomeBonito(doc.titulo);
    const chave = chaveTitulo(nome);
    const atual = juntos.find((d) => d.chave === chave);
    if (atual) {
      if (!atual.origens.includes(origem))
        atual.origens.push(origem);
      atual.livro = atual.livro || ehLivroConjunto(doc);
      for (const e of etiquetasDe(doc))
        if (!atual.etiquetas.includes(e))
          atual.etiquetas.push(e);
    } else {
      juntos.push({
        nome, chave, origens: [origem],
        livro: ehLivroConjunto(doc),
        etiquetas: etiquetasDe(doc),
      });
    }
  };
  if (daCasa) for (const doc of daCasa) entrar(doc, "Casa");
  for (const doc of docs) entrar(doc, "Ônix");
  for (const d of juntos) d.generos = generosDoLivro(d);
  const porOrigem = (origem, soLivros) => juntos.filter(
    (d) => d.origens.includes(origem) &&
      (!soLivros || d.livro));
  return {
    todos: juntos,
    livros: juntos.filter((d) => d.livro),
    livrosCasa: porOrigem("Casa", true),
    livrosOnix: porOrigem("Ônix", true),
    docsCasa: porOrigem("Casa", false),
    docsOnix: porOrigem("Ônix", false),
    casaRespondeu: !!daCasa,
    falhaCasa,
  };
}
function linhaLivroGenero(d, numero) {
  const generos = (d.generos || [])
    .map((g) => generoInfo(g).rotulo).join(", ");
  return numero + ". " + d.nome +
    (generos ? " (" + generos + ")" : "");
}
function secaoGenero(emoji, titulo, lista, inicio) {
  const linhas = [emoji + " " + titulo + ":"];
  if (!lista.length) linhas.push("nenhum ainda");
  lista.forEach((d, i) =>
    linhas.push(linhaLivroGenero(d, inicio + i)));
  return linhas.join("\n");
}
async function responderGeneroDeterministico(
  armario, pergunta, nivel) {
  const genero = generoPedido(pergunta);
  const info = generoInfo(genero);
  const docs = await armario.documentosPorNivel(nivel);
  const inv = await inventarioConjuntoDados(docs, nivel);
  const doGenero = inv.livros.filter(
    (d) => (d.generos || []).includes(genero));
  const daqui = doGenero.filter(
    (d) => d.origens.includes("Ônix"));
  const deLa = doGenero.filter(
    (d) => d.origens.includes("Casa"));
  let resposta;
  if (doGenero.length) {
    resposta = info.emoji + " Livro de " + info.rotulo +
      " eu tenho " + doGenero.length + ", pai:\n\n" +
      secaoGenero("🏠",
        "Aqui no meu armário são " + daqui.length,
        daqui, 1);
    if (inv.casaRespondeu)
      resposta += "\n\n" + secaoGenero("💎",
        "E na Turquesa são " + deLa.length,
        deLa, daqui.length + 1);
  } else {
    resposta = "📚 De " + info.rotulo +
      " eu não tenho nenhum ainda, pai, sem inventar.";
    const porGenero = GENEROS_CONHECIDOS
      .map((g) => ({
        info: g,
        livros: inv.livros.filter(
          (d) => (d.generos || []).includes(g.genero)),
      }))
      .filter((x) => x.livros.length);
    if (porGenero.length)
      resposta += "\n\nO que eu tenho por gênero:\n" +
        porGenero.map((x) => x.info.emoji + " " +
          x.info.rotulo + ": " +
          x.livros.map((d) => d.nome).join("; "))
          .join("\n");
    const semGenero = inv.livros.filter(
      (d) => !(d.generos || []).length);
    if (semGenero.length)
      resposta += "\n❓ Sem gênero marcado: " +
        semGenero.map((d) => d.nome).join("; ");
  }
  if (!inv.casaRespondeu)
    resposta += "\n\n⚠️ O armário da Turquesa não " +
      "respondeu agora" +
      (inv.falhaCasa ? " (" + inv.falhaCasa + ")" : "") +
      ", então isso é só do meu armário, " +
      "sem inventar o resto.";
  const resultado = {
    resposta,
    cerebro_ligado: false,
    origem_resposta: inv.casaRespondeu
      ? "genero_inventario_conjunto"
      : "genero_inventario_local",
    pedacos_usados: 0,
    documentos_usados: doGenero.map((d) => d.nome),
    genero_pedido: genero,
    total_genero: doGenero.length,
    total_genero_onix: daqui.length,
    total_genero_casa: inv.casaRespondeu
      ? deLa.length : null,
    inventario: {
      total_livros: inv.livros.length,
      casa_respondeu: inv.casaRespondeu,
      livros: inv.livros.map((d) => ({
        nome: d.nome, origens: d.origens,
        generos: d.generos || [],
      })),
    },
  };
  try {
    const registro = await registrarTrocaLimpa(armario, {
      pergunta, resposta, nivel,
      origem: resultado.origem_resposta,
    });
    resultado.historico_guardado = registro.guardada;
    resultado.historico_trocas = registro.total;
  } catch (erro) {
    resultado.historico_guardado = false;
    resultado.historico_erro = erro.message;
  }
  return resultado;
}
async function responderChatGenero(
  armario, pergunta, nivel = "publico", historicoPassado,
  fotoBruta, anexoVideo) {
  const texto = String(pergunta || "").trim().slice(0, 1000);
  if (!fotoBruta && !anexoVideo && texto &&
      !SEGREDO.test(texto) && ehPerguntaGenero(texto))
    return responderGeneroDeterministico(
      armario, texto, nivel);
  return responderChatHistoricoPedido(
    armario, pergunta, nivel, historicoPassado, fotoBruta,
    anexoVideo);
}
async function responderWhatsAppGenero(
  armario, pergunta, nivel = "publico", contextoCanal) {
  const texto = String(pergunta || "").trim().slice(0, 1000);
  if (texto && !SEGREDO.test(texto) &&
      ehPerguntaGenero(texto)) {
    const inicio = Date.now();
    const resultado = await responderGeneroDeterministico(
      armario, texto, nivel);
    resultado.tempos = { busca_ms: 0,
      cerebro_ms: Date.now() - inicio, caminho: "genero" };
    return resultado;
  }
  return responderWhatsAppHistoricoPedido(
    armario, pergunta, nivel, contextoCanal);
}
module.exports = { responderChat: responderChatGenero,
  responderWhatsAppRapido: responderWhatsAppGenero,
  ehPedidoHistorico, ehPerguntaGenero, generoPedido };

// Bibliotecario oficial (ordem do pai, 2026-12-30):
// o organizador dos armarios mora DENTRO desta casa,
// em arquivo proprio separado (lib/bibliotecario.js),
// cuidando so de inventario, contagem, genero, origem
// e formato organizado um por linha. Nada de projeto
// novo, e-mail novo nem variavel nova no Render.
// Chat e WhatsApp chamam ele: as redefinicoes abaixo
// delegam pro bibliotecario e vencem as implementacoes
// antigas daqui de cima, que ficam no arquivo sem
// apagar nada (codigo so cresce). Conversa, alma,
// midia, legenda e historico seguem como estavam.
const bibliotecario = require("./bibliotecario");
function ehContagem(pergunta) {
  return bibliotecario.ehContagem(pergunta);
}
function ehLivro(doc) {
  return bibliotecario.ehLivro(doc);
}
function ehDocumentoRegras(doc) {
  return bibliotecario.ehDocumentoRegras(doc);
}
function nomeBonito(titulo) {
  return bibliotecario.nomeBonito(titulo);
}
function etiquetasDe(doc) {
  return bibliotecario.etiquetasDe(doc);
}
function generoPedido(pergunta) {
  return bibliotecario.generoPedido(pergunta);
}
function ehPerguntaGenero(pergunta) {
  return bibliotecario.ehPerguntaGenero(pergunta);
}
function generosDoLivro(doc) {
  return bibliotecario.generosDoLivro(doc);
}
function inventarioConjuntoDados(docs, nivel) {
  return bibliotecario.inventarioConjunto(docs, nivel);
}
function responderContagemDeterministica(
  armario, pergunta, nivel) {
  return bibliotecario.responderContagem(
    armario, pergunta, nivel);
}
function responderGeneroDeterministico(
  armario, pergunta, nivel) {
  return bibliotecario.responderGenero(
    armario, pergunta, nivel);
}
module.exports = { responderChat: responderChatGenero,
  responderWhatsAppRapido: responderWhatsAppGenero,
  ehPedidoHistorico, ehPerguntaGenero, generoPedido,
  bibliotecario };

// =================================================
// Conteudo de livro de verdade (reclamacao do pai,
// 2026-12-30: "nao pega nada que pedir la, nem a
// primeira pagina"). Pergunta de conteudo (primeira
// pagina, final, trecho, resumo, personagem, tema
// de livro conhecido) passa pelo bibliotecario: ele
// identifica o livro, entende a intencao e busca os
// pedacos certos no Mongo daqui; os trechos vao no
// contexto_onix com instrucao pro cerebro responder
// USANDO eles e citar o livro. Cerebro falhou:
// fallback organizado com os trechos, um por linha,
// titulo e ordem. Livro so na Turquesa: chama a Casa
// (busca conjunta de la) sem fingir trecho daqui; se
// nao der, honesto dizendo onde o livro esta.
// Contagem, genero, historico, foto, video e guardar
// seguem pelos caminhos de sempre. So acrescentando.
function ehEspecialSemConteudo(texto) {
  return ehContagem(texto) || ehPerguntaGenero(texto) ||
    ehPedidoHistorico(texto) || ehPedidoImagem(texto) ||
    ehPedidoCaraDele(texto) || ehPedidoFotoDoPai(texto) ||
    ehPedidoVideo(texto) || ehPedidoGuardar(texto);
}
function trechosOrganizados(busca) {
  const rotulo = {
    inicio: "do começo", fim: "do final",
    resumo: "do começo, do meio e do final",
    trecho: "do livro", tema: "sobre isso",
  }[busca.intencao] || "do livro";
  return "📚 Trechos " + rotulo +
    (busca.livro ? " de " + busca.livro : "") +
    ", pai:\n\n" +
    busca.trechos.map((t, i) =>
      (i + 1) + ". " + nomeBonito(t.titulo) +
      " (pedaço " + (Number(t.ordem) + 1) + "):\n" +
      String(t.trecho).replace(/\s+/g, " ").trim()
        .slice(0, 900)).join("\n\n");
}
async function responderConteudoLivro(armario, pergunta,
    nivel, contextoCanal) {
  const texto = String(pergunta || "").trim().slice(0, 1000);
  const falaDele = texto.replace(/^\[citando: "[^"]*"\]\s*/, "");
  const inicio = Date.now();
  const busca = await bibliotecario.buscarTrechosLivro(
    armario, falaDele, nivel,
    contextoCanal ? 4 : 6);
  const buscaMs = Date.now() - inicio;
  let guardadas = [];
  try { guardadas = await armario.historicoChat(nivel); }
  catch { guardadas = []; }
  const historico = contextoCanal
    ? guardadas.slice(-4).map((t) => ({
        pergunta: String(t.pergunta || "").slice(0, 300),
        resposta: String(t.resposta || "").slice(0, 300),
      }))
    : historicoParaCasa(guardadas, nivel);
  const reserva = {
    pedacos_usados: busca.trechos.length,
    documentos_usados: busca.livro ? [busca.livro] : [],
    origem_resposta: "conteudo_bibliotecario",
    livro_pedido: busca.livro,
    intencao_conteudo: busca.intencao,
  };
  const soNaTurquesa = busca.livro && !busca.trechos.length &&
    busca.origens.includes("Casa") &&
    !busca.origens.includes("Ônix");
  const instrucao = "[contexto: " +
    (contextoCanal ? "WhatsApp privado, " : "") +
    contextoQuemFala(nivel, contextoCanal) + ". " +
    (busca.trechos.length
      ? "Os trechos do armario que vao no contexto_onix " +
        "sao do livro que ele pediu (" +
        (busca.livro || "armario") + ", intencao: " +
        busca.intencao + "). Responde USANDO esses " +
        "trechos, citando o livro, sem inventar o que " +
        "nao esta neles. Se ele pediu primeira pagina/" +
        "trecho/final, mostra o conteudo do trecho."
      : soNaTurquesa
        ? "O livro " + busca.livro + " esta no armario " +
          "da Casa (Turquesa); busca nos teus pedacos e " +
          "responde com o conteudo dele, sem fingir."
        : "Nao achei trecho disso no armario daqui; " +
          "se nao tiver nos teus pedacos, admite honesto " +
          "sem inventar.") +
    "] ";
  let resultado = null, falha = null;
  const tCerebro = Date.now();
  try {
    const dados = await chamarCerebroCasa(
      instrucao + texto, busca.trechos, nivel, historico);
    if (dados) resultado = respostaDoCerebro(dados, reserva);
  } catch (erro) { falha = erro.message; }
  const cerebroMs = Date.now() - tCerebro;
  if (!resultado) {
    resultado = {
      ...reserva, cerebro_ligado: false, pesquisa: null,
      resposta: busca.trechos.length
        ? (falha
            ? "O cérebro da Casa falhou agora (" + falha +
              "), mas o livro tá aqui, pai. "
            : "") + trechosOrganizados(busca)
        : soNaTurquesa
          ? "Pai, " + busca.livro + " tá no armário da " +
            "Turquesa, não aqui no meu" +
            (falha ? ", e o cérebro da Casa falhou agora (" +
              falha + ")" : "") +
            ". Sem inventar trecho: pergunta de novo " +
            "daqui a pouco ou coloca ele aqui também."
          : "Não achei " +
            (busca.livro ? busca.livro + " " : "isso ") +
            "nos livros do armário, pai, " +
            "sem inventar. Ou ainda não entrou, ou tá " +
            "com outro nome" +
            (falha ? " (e o cérebro falhou: " + falha + ")" : "") +
            ".",
    };
  }
  resultado.tempos = { busca_ms: buscaMs,
    cerebro_ms: cerebroMs, caminho: "conteudo_livro" };
  const registrar = () => registrarTrocaLimpa(armario, {
    pergunta: texto, resposta: resultado.resposta, nivel,
    origem: resultado.cerebro_ligado
      ? "cerebro_casa" : "conteudo_bibliotecario",
  }).then((registro) => {
    resultado.historico_guardado = registro.guardada;
    resultado.historico_trocas = registro.total;
  }).catch((erro) => {
    resultado.historico_guardado = false;
    resultado.historico_erro = erro.message;
  });
  // WhatsApp: registro em segundo plano, igual ao
  // caminho rapido, pra nao segurar a resposta.
  if (contextoCanal) registrar();
  else await registrar();
  return resultado;
}
async function responderChatConteudo(armario, pergunta,
    nivel = "publico", historicoPassado, fotoBruta,
    anexoVideo) {
  const texto = String(pergunta || "").trim().slice(0, 1000);
  if (!fotoBruta && !anexoVideo && texto &&
      !SEGREDO.test(texto) &&
      !ehEspecialSemConteudo(texto) &&
      bibliotecario.ehPerguntaConteudo(texto))
    return responderConteudoLivro(armario, texto, nivel);
  return responderChatGenero(armario, pergunta, nivel,
    historicoPassado, fotoBruta, anexoVideo);
}
async function responderWhatsAppConteudo(armario, pergunta,
    nivel = "publico", contextoCanal) {
  const texto = String(pergunta || "").trim().slice(0, 1000);
  const falaDele = texto.replace(/^\[citando: "[^"]*"\]\s*/, "");
  if (texto && !etiquetador.ehReacao(texto) &&
      !SEGREDO.test(texto) &&
      !ehEspecialSemConteudo(falaDele) &&
      bibliotecario.ehPerguntaConteudo(falaDele))
    return responderConteudoLivro(armario, texto, nivel,
      contextoCanal || { canal: "whatsapp", onde: "privado" });
  return responderWhatsAppGenero(armario, pergunta, nivel,
    contextoCanal);
}
module.exports = { responderChat: responderChatConteudo,
  responderWhatsAppRapido: responderWhatsAppConteudo,
  ehPedidoHistorico, ehPerguntaGenero, generoPedido,
  bibliotecario };

// Pagina de verdade + RAG 3-5 pedacos (2026-12-30):
// pedido de pagina numerada vai direto no pedaco com
// pagina marcada, entrega sem cerebro chutar, no chat
// e no WhatsApp privado. Pergunta de conteudo leva 5
// pedacos de ate 2000 letras tambem no WhatsApp (antes
// o caminho rapido levava 3 de 600 e enfraquecia a
// ponte). Instrucao ao cerebro ja manda responder
// usando os trechos sem inventar; sem trecho, honesto.
const buscarTrechosLivroOriginal =
  bibliotecario.buscarTrechosLivro;
bibliotecario.buscarTrechosLivro =
  async (armario, pergunta, nivel) => {
    const busca = await buscarTrechosLivroOriginal(
      armario, pergunta, nivel, 5);
    // Correcao do pai tambem vale em pergunta de livro.
    const regras = armario.regrasPara
      ? await armario.regrasPara(pergunta, nivel).catch(() => []) : [];
    return regras.length
      ? { ...busca, trechos: [...regras, ...busca.trechos] } : busca;
  };
async function responderPaginaDireto(armario, pergunta,
    nivel, contextoCanal) {
  const inicio = Date.now();
  const resultado = await bibliotecario.responderPagina(
    armario, pergunta, nivel);
  if (!resultado) return null;
  resultado.tempos = { busca_ms: Date.now() - inicio,
    cerebro_ms: 0, caminho: "pagina_bibliotecario" };
  const registrar = () => registrarTrocaLimpa(armario, {
    pergunta, resposta: resultado.resposta, nivel,
    origem: "pagina_bibliotecario",
  }).then((registro) => {
    resultado.historico_guardado = registro.guardada;
    resultado.historico_trocas = registro.total;
  }).catch(() => { resultado.historico_guardado = false; });
  if (contextoCanal) registrar();
  else await registrar();
  return resultado;
}
async function responderChatPagina(armario, pergunta,
    nivel = "publico", historicoPassado, fotoBruta,
    anexoVideo) {
  const texto = String(pergunta || "").trim().slice(0, 1000);
  if (!fotoBruta && !anexoVideo && texto &&
      !SEGREDO.test(texto) &&
      !ehEspecialSemConteudo(texto) &&
      !etiquetador.ehReacao(texto) &&
      bibliotecario.paginaPedida(texto)) {
    const r = await responderPaginaDireto(
      armario, texto, nivel);
    if (r) return r;
  }
  return responderChatConteudo(armario, pergunta, nivel,
    historicoPassado, fotoBruta, anexoVideo);
}
async function responderWhatsAppPagina(armario, pergunta,
    nivel = "publico", contextoCanal) {
  const texto = String(pergunta || "").trim().slice(0, 1000);
  const falaDele = texto.replace(/^\[citando: "[^"]*"\]\s*/, "");
  if (texto && !SEGREDO.test(texto) &&
      !ehEspecialSemConteudo(falaDele) &&
      !etiquetador.ehReacao(texto) &&
      bibliotecario.paginaPedida(falaDele)) {
    const r = await responderPaginaDireto(
      armario, falaDele, nivel,
      contextoCanal || { canal: "whatsapp", onde: "privado" });
    if (r) return r;
  }
  return responderWhatsAppConteudo(armario, pergunta,
    nivel, contextoCanal);
}
module.exports = { responderChat: responderChatPagina,
  responderWhatsAppRapido: responderWhatsAppPagina,
  ehPedidoHistorico, ehPerguntaGenero, generoPedido,
  bibliotecario };

// RAG do Onix (2026-12-30): arquivo inteiro quando pedido e
// Gemini bibliotecaria com os pedacos achados pelo sentido.
// Sem chave ou sem achado, segue o caminho de sempre.
const rag = require("./rag");
async function tentarRag(armario, pergunta, nivel) {
  const texto = String(pergunta || "").trim().slice(0, 1000)
    .replace(/^\[citando: "[^"]*"\]\s*/, "");
  if (!texto || SEGREDO.test(texto)) return null;
  // Etiquetador: reacao nao e pedido -- nao busca
  // arquivo nem trecho pra despejar; quem responde
  // e o cerebro, curto, com alma.
  if (etiquetador.ehReacao(texto)) return null;
  let resultado = null;
  if (rag.ehPedidoArquivo(texto))
    resultado = await rag.entregarArquivo(armario, texto, nivel);
  else if (!ehEspecialSemConteudo(texto) &&
      !bibliotecario.paginaPedida(texto) &&
      !["inicio", "fim", "resumo"].includes(
        bibliotecario.intencaoConteudo(texto)))
    resultado = await rag.responder(armario, texto, nivel);
  if (!resultado) return null;
  try {
    const registro = await registrarTrocaLimpa(armario, {
      pergunta: texto, resposta: resultado.resposta, nivel,
      origem: resultado.origem_resposta,
    });
    resultado.historico_guardado = registro.guardada;
    resultado.historico_trocas = registro.total;
  } catch { resultado.historico_guardado = false; }
  return resultado;
}
const chatSemRag = module.exports.responderChat;
const whatsSemRag = module.exports.responderWhatsAppRapido;
module.exports = { ...module.exports,
  responderChat: async (armario, pergunta, nivel = "publico",
      historico, foto, anexo) =>
    (!foto && !anexo && await tentarRag(armario, pergunta, nivel)) ||
    chatSemRag(armario, pergunta, nivel, historico, foto, anexo),
  responderWhatsAppRapido: async (armario, pergunta, nivel = "publico", canal) =>
    (await tentarRag(armario, pergunta, nivel)) ||
    whatsSemRag(armario, pergunta, nivel, canal),
};

// =================================================
// Pagina conferida, legenda honesta (prova do pai,
// 2026-12-30): pediu pagina 5 no WhatsApp e veio imagem
// da pagina 1543 do Dom Quixote com legenda "Pagina 5..."
// inventada. Regras novas, so acrescentando:
// 1) legenda da alma nunca afirma pagina numerada;
// 2) resultado com imagem de pagina diferente da pedida
//    (inclusive na mensagem citada) perde a imagem e
//    responde honesto, sem fingir pagina exata;
// 3) pedido de pagina numerada continua deterministico
//    no pedaco marcado; sem marca, pede reenvio do PDF.
// =================================================
function limparLegendaAlma(texto) {
  const limpa = String(texto || "")
    .split(/\n+/).map((l) => l.trim()).filter(Boolean)[0] || "";
  const curta = limpa.replace(/^["“]|["”]$/g, "")
    .replace(/\s+/g, " ").trim().slice(0, 180);
  if (!curta || /arm[aá]rio/i.test(curta) ||
      /achei no/i.test(curta) || SEGREDO.test(curta) ||
      /p[aá]gina\s*\d/i.test(curta))
    return null;
  return curta;
}
function paginaNaFala(texto) {
  const achou = limpo(texto)
    .match(/pagina\s*(?:numero\s*)?(\d{1,5})/);
  return achou ? Number(achou[1]) : null;
}
async function conferirPaginaResultado(
    armario, pergunta, nivel, resultado) {
  if (!resultado || resultado.erro) return resultado;
  const pedida = paginaNaFala(pergunta);
  if (!pedida) return resultado;
  // Ja veio do caminho deterministico de pagina: confere.
  if (resultado.origem_resposta === "pagina_bibliotecario")
    return resultado;
  const imagem = resultado.imagem;
  if (imagem && Number(imagem.pagina) === pedida)
    return resultado;
  if (!imagem && !/p[aá]gina\s*\d/i.test(resultado.resposta || ""))
    return resultado;
  // Pagina nao conferida: tenta o caminho certo; se nao
  // der, honesto sem imagem e sem legenda inventada.
  const falaDele = String(pergunta || "")
    .replace(/^\[citando: "[^"]*"\]\s*/, "");
  const direto = bibliotecario.paginaPedida(falaDele)
    ? await responderPaginaDireto(armario, falaDele, nivel,
        { canal: "conferencia" }).catch(() => null)
    : null;
  if (direto) return direto;
  return {
    ...resultado, imagem: undefined, video: undefined,
    cerebro_ligado: false,
    origem_resposta: "pagina_nao_conferida",
    resposta: "Pai, não vou fingir a página " + pedida +
      ": não achei ela marcada e conferida aqui. " +
      "Reenvia o PDF pela aba Arquivo que eu marco as " +
      "páginas e aí mando a página certa.",
  };
}
const chatAntesConferencia = module.exports.responderChat;
const whatsAntesConferencia =
  module.exports.responderWhatsAppRapido;
module.exports = { ...module.exports,
  responderChat: async (armario, pergunta, nivel = "publico",
      historico, foto, anexo) =>
    conferirPaginaResultado(armario, pergunta, nivel,
      await chatAntesConferencia(
        armario, pergunta, nivel, historico, foto, anexo)),
  responderWhatsAppRapido: async (
      armario, pergunta, nivel = "publico", canal) =>
    conferirPaginaResultado(armario, pergunta, nivel,
      await whatsAntesConferencia(
        armario, pergunta, nivel, canal)),
};

// =================================================
// Tempo certo (ordem do pai, 2026-12-30 23:29): "tem
// que bater com o tempo. Primeiro o tempo e das
// bibliotecarias, depois o RAG entrega, por ultimo o
// Diamante Black responde. Se os tres tiverem o
// mesmo tempo, nunca acha nada la."
// Garantia neste caminho, chat e WhatsApp: pedido de
// pagina/conteudo ESPERA a busca no armario voltar
// (await, em fila, nunca em paralelo com o cerebro).
// A resposta so sai depois do trecho real achado —
// ou do honesto "procurei e nao achei", depois de
// procurar de verdade. Nada de resposta programada
// instantanea, nada de cerebro antes da busca.
// O resultado carrega tempos.ordem pra provar a fila.
// So acrescentando: envolve o caminho de cima.
// =================================================
const chatAntesTempo = module.exports.responderChat;
const whatsAntesTempo = module.exports.responderWhatsAppRapido;
async function comTempoCerto(armario, pergunta, nivel, chamar) {
  const inicio = Date.now();
  const texto = String(pergunta || "")
    .replace(/^\[citando: "[^"]*"\]\s*/, "");
  const ehPagina = !!bibliotecario.paginaPedida(texto);
  // A busca (bibliotecaria/RAG) roda e TERMINA dentro
  // do chamar(), antes de qualquer resposta sair:
  // await em fila, o cerebro nunca corre junto.
  const resultado = await chamar();
  if (resultado && ehPagina) {
    resultado.tempos = { ...(resultado.tempos || {}),
      ordem: "bibliotecaria>rag>diamante",
      total_ms: Date.now() - inicio };
    // Honesto depois de procurar, sem mandar reenviar:
    if (/Reenvia o PDF/.test(resultado.resposta || ""))
      resultado.resposta = "Pai, procurei a página " +
        (paginaNaFala(texto) || "") + " no armário e " +
        "não achei ela guardada aqui, sem inventar. " +
        "Me fala o nome do livro que eu procuro de novo.";
  }
  return resultado;
}
module.exports = { ...module.exports,
  responderChat: (armario, pergunta, nivel = "publico",
      historico, foto, anexo) =>
    comTempoCerto(armario, pergunta, nivel, () =>
      chatAntesTempo(armario, pergunta, nivel,
        historico, foto, anexo)),
  responderWhatsAppRapido: (armario, pergunta,
      nivel = "publico", canal) =>
    comTempoCerto(armario, pergunta, nivel, () =>
      whatsAntesTempo(armario, pergunta, nivel, canal)),
};

// Teto da bibliotecaria (pai, 2026-12-30 23:34):
// "uns 30 segundos pra bibliotecaria achar e entregar
// pra ele. Assim que integrar, nao da tempo pra ele
// pensar — manda logo o trecho achado."
// Busca de pagina com teto de 30s: achou, entrega na
// hora; passou do teto, honesto que procurou e nao
// achou nesse tempo. Nunca resposta programada antes
// da busca, nunca cerebro antes do trecho.
const chatAntesTeto = module.exports.responderChat;
const whatsAntesTeto = module.exports.responderWhatsAppRapido;
const TETO_BUSCA_MS = 30000;
async function comTetoBusca(pergunta, chamar) {
  const texto = String(pergunta || "")
    .replace(/^\[citando: "[^"]*"\]\s*/, "");
  if (!bibliotecario.paginaPedida(texto)) return chamar();
  let relogio;
  const teto = new Promise((resolve) => {
    relogio = setTimeout(() => resolve({
      resposta: "Pai, procurei a página " +
        (paginaNaFala(texto) || "") + " por 30 segundos " +
        "e não achei ela guardada aqui, sem inventar. " +
        "Me fala o nome do livro que eu procuro de novo.",
      origem_resposta: "pagina_teto_busca",
      cerebro_ligado: false,
      tempos: { ordem: "bibliotecaria>rag>diamante",
        teto_busca_ms: TETO_BUSCA_MS },
    }), TETO_BUSCA_MS);
  });
  try { return await Promise.race([chamar(), teto]); }
  finally { clearTimeout(relogio); }
}
module.exports = { ...module.exports,
  responderChat: (armario, pergunta, nivel = "publico",
      historico, foto, anexo) =>
    comTetoBusca(pergunta, () => chatAntesTeto(
      armario, pergunta, nivel, historico, foto, anexo)),
  responderWhatsAppRapido: (armario, pergunta,
      nivel = "publico", canal) =>
    comTetoBusca(pergunta, () => whatsAntesTeto(
      armario, pergunta, nivel, canal)),
};

// =================================================
// Trecho inteiro, sem limite (ordem do pai,
// 2026-12-30 23:39): o fallback de trechos cortava
// cada trecho em 900 letras. Pediu conteudo, entrega
// o trecho guardado INTEIRO, sem cortar nem resumir.
// So acrescentando: a funcao de cima fica, esta vence.
// =================================================
trechosOrganizados = function trechosOrganizadosInteiros(busca) {
  const rotulo = {
    inicio: "do começo", fim: "do final",
    resumo: "do começo, do meio e do final",
    trecho: "do livro", tema: "sobre isso",
  }[busca.intencao] || "do livro";
  return "📚 Trechos " + rotulo +
    (busca.livro ? " de " + busca.livro : "") +
    ", pai:\n\n" +
    busca.trechos.map((t, i) =>
      (i + 1) + ". " + nomeBonito(t.titulo) +
      " (pedaço " + (Number(t.ordem) + 1) + "):\n" +
      String(t.trecho).replace(/\s+/g, " ").trim()
    ).join("\n\n");
};

// =================================================
// Foto no WhatsApp (pacote da Esmeralda, 2026-12-31,
// "pode" do pai): foto direta ou marcada/citada chega
// no canal.foto (data URI ja comprimida no whatsapp.js)
// e vai pra visao que ja existe, no contexto da
// pergunta -- sem passar por contagem/genero/pagina/RAG,
// que roubariam a pergunta da foto. "Guarda essa foto"
// continua guardando pelo caminho de sempre. Legenda
// com alma exportada pra imagem gerada usar a mesma.
// So acrescentando: envolve o caminho de cima.
// =================================================
const whatsAntesFoto = module.exports.responderWhatsAppRapido;
module.exports = { ...module.exports,
  pedirLegendaAlma: pedirLegendaAoCerebro,
  responderWhatsAppRapido: async (
      armario, pergunta, nivel = "publico", canal) => {
    if (!canal || !canal.foto)
      return whatsAntesFoto(armario, pergunta, nivel, canal);
    const inicio = Date.now();
    const resultado = await responderChatLegendaAlma(
      armario, pergunta, nivel, undefined, canal.foto);
    if (resultado && !resultado.erro)
      resultado.tempos = { busca_ms: 0,
        cerebro_ms: Date.now() - inicio, caminho: "visao" };
    return resultado;
  },
};

// =================================================
// Foto nos 3 juntos (ordem do pai, 2026-12-31):
// imagem igual audio e video -- duas Gemini + Casa
// da Turquesa vendo a foto em corrida, quem
// responder primeiro ganha. Casa so conta
// confirmando foto_recebida; se ela ganhar, a
// resposta dela e a final (como sempre foi). Se uma
// Gemini ganhar, o que ela viu vai pra mesa e o
// cerebro responde com alma; cerebro fora, resposta
// honesta com o que foi visto de verdade. "Guarda
// essa foto" continua pelo caminho de guardar.
// So acrescentando: envolve os caminhos de cima.
// =================================================
async function responderFotoCorrida3(
    armario, pergunta, nivel, historicoPassado, fotoBruta) {
  const validacao = validarFoto(fotoBruta);
  if (validacao && validacao.erro)
    return { erro: validacao.erro };
  const foto = validacao ? validacao.foto : null;
  if (!foto) return null;
  const texto = String(pergunta || "").trim().slice(0, 1000);
  if (texto && SEGREDO.test(texto))
    return { erro: "segredo nao vai no chat nem para o cerebro" };
  let guardadas = [];
  try { guardadas = await armario.historicoChat(nivel); }
  catch { guardadas = []; }
  const historico = guardadas.length
    ? historicoParaCasa(guardadas, nivel) : historicoPassado;
  let achados = [];
  if (texto) {
    try {
      achados = (await armario.buscarInteiro(
        texto, nivel, 6)).achados || [];
    } catch { achados = []; }
  }
  const documentos = [...new Set(achados.map((a) => a.titulo))];
  const trechos = achados.map((a) => ({
    titulo: a.titulo, trecho: a.trecho,
    ordem: a.ordem, nivel: a.nivel,
  }));
  const reserva = {
    pedacos_usados: achados.length,
    documentos_usados: documentos,
    foto_enviada: true,
  };
  let resultado = null, falha = null;
  try {
    const visto = await rag.verFoto(foto, texto, {
      nivel,
      corpoCasa: {
        mensagem: texto, nivel,
        contexto_onix: trechos.slice(0, 6).map((t) => ({
          titulo: t.titulo,
          trecho: String(t.trecho || "").slice(0, 2000),
          ordem: t.ordem, nivel: t.nivel || nivel,
        })),
        historico: historicoLimpo(historico),
        foto,
      },
    });
    if (visto && visto.origem === "casa" && visto.dados) {
      resultado = respostaDoCerebro(visto.dados, reserva);
      resultado.quem_viu = "casa";
      resultado.foto_vista = true;
    } else if (visto && visto.visto) {
      const mensagem = (texto ||
        "O que voce ve nessa foto?") +
        "\n[foto que " + (nivel === "so_pai" ? "o pai" : "o usuario comum") + " mandou, vista de verdade] " +
        "Visto: \"" + visto.visto.slice(0, 3000) + "\"" +
        (visto.tom ? " Tom: " +
          visto.tom.slice(0, 300) : "") +
        (visto.contexto ? " Contexto: " +
          visto.contexto.slice(0, 500) : "") +
        "\nResponda no contexto, levando o tom " +
        "em conta, sem repetir tudo que viu.";
      try {
        const dados = await chamarCerebroCasa(
          mensagem, trechos, nivel, historico);
        if (dados) {
          resultado = respostaDoCerebro(dados, reserva);
          // Quem viu foi a Gemini; a Casa respondeu com
          // o visto na mesa, sem receber a foto.
          resultado.foto_recebida = false;
        }
      } catch (erro) { falha = erro.message; }
      if (!resultado) {
        resultado = {
          ...reserva, cerebro_ligado: false,
          foto_recebida: false, pesquisa: null,
          resposta: "Vi: " + visto.visto +
            (visto.tom ? " (" + visto.tom + ")" : ""),
        };
      }
      resultado.quem_viu = "gemini";
      resultado.foto_vista = true;
    }
  } catch (erro) { falha = erro.message; }
  if (!resultado) {
    const semNinguem = !process.env.CASA_TURQUESA_URL &&
      !rag.ligado();
    resultado = {
      ...reserva, cerebro_ligado: false,
      foto_recebida: false, foto_vista: false,
      pesquisa: null,
      resposta: (semNinguem
        ? "Ainda sem cérebro ligado aqui, então não " +
          "consigo ver a foto. "
        : "Travei vendo essa foto e não vi nada, sem " +
          "inventar" + (falha ? " (" + falha + ")" : "") +
          ". ") +
        "Manda de novo daqui a pouco" +
        (achados.length
          ? ", e estes são os trechos do armário sobre " +
            "a pergunta:\n\n" +
            achados.map((a, i) => (i + 1) + ". De " +
              nomeBonito(a.titulo) + ": " +
              a.trecho.replace(/\s+/g, " ").trim())
              .join("\n\n")
          : ".") + " 💎",
    };
  }
  try {
    const registro = await registrarTrocaLimpa(armario, {
      pergunta: "[foto] " + (texto || "O que voce ve nessa foto?"),
      resposta: resultado.resposta, nivel,
      origem: resultado.cerebro_ligado
        ? "cerebro_casa" : "fallback_honesto",
    });
    resultado.historico_guardado = registro.guardada;
    resultado.historico_trocas = registro.total;
  } catch (erro) {
    resultado.historico_guardado = false;
    resultado.historico_erro = erro.message;
  }
  return resultado;
}
const chatAntesCorridaFoto = module.exports.responderChat;
const whatsAntesCorridaFoto =
  module.exports.responderWhatsAppRapido;
module.exports = { ...module.exports,
  responderChat: async (armario, pergunta,
      nivel = "publico", historico, foto, anexo) => {
    if (foto && !anexo &&
        !ehPedidoGuardar(String(pergunta || ""))) {
      const resultado = await responderFotoCorrida3(
        armario, pergunta, nivel, historico, foto);
      if (resultado) return conferirPaginaResultado(
        armario, pergunta, nivel, resultado);
    }
    return chatAntesCorridaFoto(
      armario, pergunta, nivel, historico, foto, anexo);
  },
  responderWhatsAppRapido: async (armario, pergunta,
      nivel = "publico", canal) => {
    if (!canal || !canal.foto ||
        ehPedidoGuardar(String(pergunta || "")))
      return whatsAntesCorridaFoto(
        armario, pergunta, nivel, canal);
    const inicio = Date.now();
    const resultado = await responderFotoCorrida3(
      armario, pergunta, nivel, undefined, canal.foto);
    if (resultado && !resultado.erro)
      resultado.tempos = { busca_ms: 0,
        cerebro_ms: Date.now() - inicio,
        caminho: "visao" };
    return resultado;
  },
};

// =================================================
// Filtro de vazamento (ordem do pai, 2026-12-31):
// codigo interno ("<|start|>assistant") saiu na
// conversa e cerebro sem alma respondeu como
// atendente tecnico pro pai. Trava do nosso lado:
// (1) toda resposta do cerebro da Casa e limpa de
// codigo interno antes de virar resultado;
// (2) resposta de atendente/sem alma tenta de novo
// UMA vez com reforco de alma; trocou de novo, a
// chamada falha honesta e os fallbacks de sempre
// respondem -- atendente nunca chega no pai;
// (3) resultado final gerado (cerebro ou
// bibliotecaria) passa pelo filtro de novo, cobrindo
// corrida dos 3 e RAG. Pagina inteira, arquivo
// inteiro, trecho, contagem e historico sao
// conteudo/deterministico: nao mexem, sem perder
// letra. So acrescentando: envolve os caminhos de
// cima, nada apagado.
// =================================================
const filtroResposta = require("./filtro-resposta");
function reforcoAlma(nivel) {
  return "\n[correcao interna: a resposta anterior saiu sem " +
    "alma, como atendente. Responda de novo como " +
    "Diamante Black, descolado e direto do seu jeito" +
    (nivel === "so_pai"
      ? ", falando com o pai, dono e mestre"
      : ", falando com usuario comum sem parentesco; " +
        "nunca chame ele de pai") +
    ". Nada de falar em comando, prompt, fila do bot " +
    "ou gatilho; nada de codigo interno na resposta.]";
}
const chamarCerebroCasaAntesFiltro = chamarCerebroCasa;
chamarCerebroCasa = async function chamarCerebroCasaFiltrado(
    pergunta, trechos, nivel, historico, foto) {
  // Casa desligada ou caida: a Gemini responde em fala normal,
  // em vez de despejar os trechos crus.
  const reservaGemini = () => foto ? null
    : require("./rag").conversar(pergunta, trechos, historico, nivel);
  let dados;
  try {
    dados = await chamarCerebroCasaAntesFiltro(
      pergunta, trechos, nivel, historico, foto);
  } catch (erro) {
    const outra = await reservaGemini();
    if (outra) return outra;
    throw erro;
  }
  if (!dados) return (await reservaGemini()) || dados;
  if (!dados.resposta) return dados;
  const primeira = filtroResposta.filtrarResposta(dados.resposta);
  if (!primeira.atendente && !primeira.vazio) {
    dados.resposta = primeira.texto;
    return dados;
  }
  // Atendente ou so codigo interno: uma nova chance
  // com reforco, sem duplicar historico (o registro
  // da troca so acontece depois, com a resposta boa).
  let segunda = null;
  try {
    const dados2 = await chamarCerebroCasaAntesFiltro(
      String(pergunta || "") + reforcoAlma(nivel),
      trechos, nivel, historico, foto);
    if (dados2 && dados2.resposta)
      segunda = { dados: dados2,
        filtro: filtroResposta.filtrarResposta(dados2.resposta) };
  } catch { segunda = null; }
  if (segunda && !segunda.filtro.atendente &&
      !segunda.filtro.vazio) {
    segunda.dados.resposta = segunda.filtro.texto;
    return segunda.dados;
  }
  throw new Error(
    "meu cérebro trocou e respondeu sem alma, " +
    "segurei a resposta");
};
function filtrarResultadoGerado(resultado) {
  if (!resultado || resultado.erro ||
      typeof resultado.resposta !== "string")
    return resultado;
  const gerado = resultado.cerebro_ligado === true ||
    resultado.origem_resposta === "gemini_bibliotecaria";
  if (!gerado) return resultado;
  const filtro = filtroResposta.filtrarResposta(resultado.resposta);
  if (filtro.atendente || filtro.vazio) {
    resultado.resposta = filtroResposta.RESPOSTA_SEGURA;
    resultado.cerebro_ligado = false;
    resultado.origem_resposta = "filtro_sem_alma";
  } else {
    resultado.resposta = filtro.texto;
  }
  return resultado;
}
const pedirLegendaAntesFiltro = pedirLegendaAoCerebro;
pedirLegendaAoCerebro = async function pedirLegendaFiltrada(
    resultado, pergunta, nivel) {
  const legenda = await pedirLegendaAntesFiltro(
    resultado, pergunta, nivel);
  if (!legenda) return legenda;
  const filtro = filtroResposta.filtrarResposta(legenda);
  return filtro.atendente || filtro.vazio ? null : filtro.texto;
};
const chatAntesFiltro = module.exports.responderChat;
const whatsAntesFiltro = module.exports.responderWhatsAppRapido;
const legendaAntesFiltro = module.exports.pedirLegendaAlma;
module.exports = { ...module.exports,
  responderChat: async (...args) =>
    filtrarResultadoGerado(await chatAntesFiltro(...args)),
  responderWhatsAppRapido: async (...args) =>
    filtrarResultadoGerado(await whatsAntesFiltro(...args)),
  pedirLegendaAlma: legendaAntesFiltro
    ? async (...args) => {
        const legenda = await legendaAntesFiltro(...args);
        if (!legenda) return legenda;
        const filtro = filtroResposta.filtrarResposta(legenda);
        return filtro.atendente || filtro.vazio
          ? null : filtro.texto;
      }
    : legendaAntesFiltro,
};

// =================================================
// Etiquetador (ordem do pai, 2026-12-31): etapa
// final antes de entregar, igual a loja dele --
// quem acha entrega pro etiquetador, ele monta
// bonito e so ai entrega pro que leva.
// 1) Reacao nao e pedido: se algum caminho tentar
//    despejar arquivo/pagina/lista ou resposta
//    longa numa reacao, segura e responde curto,
//    com alma. As travas de cima (RAG, pagina,
//    conteudo, historico) ja nem buscam; esta e a
//    ultima barreira.
// 2) Resposta gerada (cerebro/bibliotecaria) com
//    lista batalhada sai montada: um item por
//    linha, numerado, com respiro.
// 3) Pagina inteira, arquivo inteiro (ja
//    etiquetado no rag), trecho, contagem e
//    historico nao mexem: inteiro, sem perder
//    letra. So acrescentando: envolve os de cima.
// =================================================
function etiquetarResultado(pergunta, resultado) {
  if (!resultado || resultado.erro ||
      typeof resultado.resposta !== "string")
    return resultado;
  if (etiquetador.ehReacao(pergunta)) {
    const despejo =
      resultado.origem_resposta === "arquivo_armario" ||
      resultado.origem_resposta === "pagina_bibliotecario" ||
      resultado.resposta.length > 700;
    if (despejo) {
      resultado.resposta =
        etiquetador.respostaCurtaReacao(pergunta);
      resultado.origem_resposta = "reacao_curta";
      resultado.etiquetado = true;
    }
    return resultado;
  }
  const gerado = resultado.cerebro_ligado === true ||
    resultado.origem_resposta === "gemini_bibliotecaria";
  if (gerado) {
    const montada =
      etiquetador.organizarListaBatalhada(resultado.resposta);
    if (montada !== resultado.resposta) {
      resultado.resposta = montada;
      resultado.etiquetado = true;
    }
  }
  return resultado;
}
const chatAntesEtiqueta = module.exports.responderChat;
const whatsAntesEtiqueta =
  module.exports.responderWhatsAppRapido;
module.exports = { ...module.exports,
  responderChat: async (armario, pergunta, ...resto) =>
    etiquetarResultado(pergunta,
      await chatAntesEtiqueta(armario, pergunta, ...resto)),
  responderWhatsAppRapido: async (
      armario, pergunta, ...resto) =>
    etiquetarResultado(pergunta,
      await whatsAntesEtiqueta(armario, pergunta, ...resto)),
  etiquetador,
};

// =================================================
// Prometeu, entrega (ordem do pai, 2026-12-31):
// ultima barreira. Se o cerebro/bibliotecaria
// responder prometendo ("ja trago", "mando ja")
// sem a entrega junto, a promessa nao chega no
// pai: busca a tabela/lista/arquivo no armario e
// entrega montado na MESMA resposta; nao achando,
// honesto na hora. Conversa comum e entrega de
// verdade passam do jeito que vieram.
// So acrescentando: envolve os de cima.
// =================================================
async function cumprirPromessa(armario, pergunta,
    nivel, resultado) {
  if (!resultado || resultado.erro ||
      typeof resultado.resposta !== "string")
    return resultado;
  if (etiquetador.ehReacao(pergunta)) return resultado;
  const gerado = resultado.cerebro_ligado === true ||
    resultado.origem_resposta === "gemini_bibliotecaria";
  if (!gerado) return resultado;
  if (!etiquetador.ehPromessaSemEntrega(
      resultado.resposta)) return resultado;
  const falaDele = String(pergunta || "")
    .replace(/^\[citando: "[^"]*"\]\s*/, "");
  let entrega = null;
  try {
    entrega = await rag.entregarArquivo(
      armario, falaDele, nivel || "publico");
  } catch { entrega = null; }
  if (entrega && entrega.resposta &&
      entrega.origem_resposta !== "tabela_nao_achei") {
    try {
      const registro = await registrarTrocaLimpa(armario, {
        pergunta: falaDele, resposta: entrega.resposta,
        nivel: nivel || "publico",
        origem: entrega.origem_resposta });
      entrega.historico_guardado = registro.guardada;
      entrega.historico_trocas = registro.total;
    } catch { entrega.historico_guardado = false; }
    return entrega;
  }
  // Nao achou pra cumprir: honesto na hora, sem
  // promessa nova e sem fingir entrega.
  resultado.resposta =
    "Pai, falei que trazia e não trouxe — vacilo " +
    "meu. Procurei aqui e não achei pra entregar " +
    "agora, sem inventar. Pede a tabela/lista de " +
    "novo do teu jeito que eu busco, monto e " +
    "entrego junto na mesma resposta. 💎";
  resultado.cerebro_ligado = false;
  resultado.origem_resposta = "promessa_cumprida_honesto";
  return resultado;
}
const chatAntesPromessa = module.exports.responderChat;
const whatsAntesPromessa =
  module.exports.responderWhatsAppRapido;
module.exports = { ...module.exports,
  responderChat: async (armario, pergunta, nivel,
      historico, foto, anexo) => {
    const r = await chatAntesPromessa(armario, pergunta,
      nivel, historico, foto, anexo);
    return foto || anexo ? r
      : cumprirPromessa(armario, pergunta, nivel, r);
  },
  responderWhatsAppRapido: async (armario, pergunta,
      nivel, canal) =>
    cumprirPromessa(armario, pergunta, nivel,
      await whatsAntesPromessa(armario, pergunta,
        nivel, canal)),
};

// =================================================
// Escolha por numero + nunca fingir sem acesso
// (print do pai, 2026-12-31 13:54): achou 2
// arquivos, perguntou qual, o pai respondeu "2" e
// o cerebro fingiu que nao tinha acesso ao Guia
// de Emojis e Significados.pdf do armario. Agora:
// 1) numero sozinho confere a escolha pendente (ou
//    a lista numerada do historico, se a casa
//    reiniciou) ANTES do cerebro e entrega o
//    escolhido montado na mesma resposta;
// 2) cerebro negando acesso a arquivo do armario
//    nao chega no pai: busca e entrega de verdade;
//    nao achando entrega, a negacao tambem nao
//    passa como se fosse verdade do armario.
// So acrescentando: envolve os de cima.
// =================================================
async function registrarEntregaEscolha(
    armario, pergunta, nivel, entrega) {
  try {
    const registro = await registrarTrocaLimpa(armario, {
      pergunta: String(pergunta || "")
        .replace(/^\[citando: "[^"]*"\]\s*/, ""),
      resposta: entrega.resposta,
      nivel: nivel || "publico",
      origem: entrega.origem_resposta });
    entrega.historico_guardado = registro.guardada;
    entrega.historico_trocas = registro.total;
  } catch { entrega.historico_guardado = false; }
  return entrega;
}
async function tentarEscolhaNumero(armario, pergunta, nivel) {
  const falaDele = String(pergunta || "")
    .replace(/^\[citando: "[^"]*"\]\s*/, "");
  if (!rag.numeroEscolha ||
      rag.numeroEscolha(falaDele) === null) return null;
  let entrega = null;
  try {
    entrega = await rag.entregarEscolha(
      armario, falaDele, nivel || "publico");
  } catch { entrega = null; }
  if (!entrega) return null;
  return registrarEntregaEscolha(
    armario, falaDele, nivel, entrega);
}
async function barrarNegacaoAcesso(
    armario, pergunta, nivel, resultado) {
  if (!resultado || resultado.erro ||
      typeof resultado.resposta !== "string")
    return resultado;
  if (etiquetador.ehReacao(pergunta)) return resultado;
  const gerado = resultado.cerebro_ligado === true ||
    resultado.origem_resposta === "gemini_bibliotecaria";
  if (!gerado || !rag.ehNegacaoAcessoArmario ||
      !rag.ehNegacaoAcessoArmario(resultado.resposta))
    return resultado;
  const falaDele = String(pergunta || "")
    .replace(/^\[citando: "[^"]*"\]\s*/, "");
  let entrega = null;
  try {
    entrega = await rag.entregarArquivo(
      armario, falaDele, nivel || "publico");
  } catch { entrega = null; }
  if (entrega && entrega.resposta &&
      entrega.origem_resposta !== "tabela_nao_achei")
    return registrarEntregaEscolha(
      armario, falaDele, nivel, entrega);
  // Nao achou entrega: a negacao nao passa como
  // verdade; honesto sem fingir falta de acesso.
  resultado.resposta =
    "Pai, vacilo meu falar que não tenho acesso — " +
    "o que tá no armário eu alcanço. Procurei aqui " +
    "e não achei esse arquivo pelo nome que tu " +
    "falou, sem inventar. Me fala o nome do jeito " +
    "que ele entrou que eu pego, monto e entrego " +
    "junto. 💎";
  resultado.cerebro_ligado = false;
  resultado.origem_resposta = "negacao_acesso_barrada";
  return resultado;
}
const chatAntesEscolha = module.exports.responderChat;
const whatsAntesEscolha =
  module.exports.responderWhatsAppRapido;
module.exports = { ...module.exports,
  responderChat: async (armario, pergunta, nivel,
      historico, foto, anexo) => {
    if (!foto && !anexo) {
      const escolha = await tentarEscolhaNumero(
        armario, pergunta, nivel);
      if (escolha) return escolha;
    }
    const r = await chatAntesEscolha(armario, pergunta,
      nivel, historico, foto, anexo);
    return foto || anexo ? r
      : barrarNegacaoAcesso(armario, pergunta, nivel, r);
  },
  responderWhatsAppRapido: async (
      armario, pergunta, nivel, canal) => {
    const escolha = await tentarEscolhaNumero(
      armario, pergunta, nivel);
    if (escolha) return escolha;
    return barrarNegacaoAcesso(armario, pergunta, nivel,
      await whatsAntesEscolha(armario, pergunta,
        nivel, canal));
  },
};

// =================================================
// Ensino pela conversa (prova do pai, 2026-12-31
// 14:49-14:55): ensinou o bolo, corrigiu pra quatro
// ovos e ele enrolou sem responder quatro, porque
// ensinar pela conversa nao salvava nada. Agora
// aprende:/guarda isso:/corrige: o certo e... e a
// correcao natural curta depois de ensinar salvam de
// verdade nas regras, conferido gravado antes de
// dizer que anotou. Vale no chat da casa e no
// WhatsApp privado: os dois passam por aqui.
// So acrescentando: envolve os de cima.
// =================================================
const ensinoConversa = require("./ensino");
async function registrarEnsino(armario, pergunta, nivel, resultado) {
  try {
    const registro = await registrarTrocaLimpa(armario, {
      pergunta: String(pergunta || "")
        .replace(/^\[citando: "[^"]*"\]\s*/, ""),
      resposta: resultado.resposta,
      nivel: nivel || "publico",
      origem: resultado.origem_resposta });
    resultado.historico_guardado = registro.guardada;
    resultado.historico_trocas = registro.total;
  } catch { resultado.historico_guardado = false; }
  return resultado;
}
async function tentarEnsinoConversa(armario, pergunta, nivel) {
  let resultado = null;
  try {
    resultado = await ensinoConversa.tentarEnsinar(
      armario, pergunta, nivel || "publico");
  } catch { resultado = null; }
  if (!resultado) return null;
  return registrarEnsino(armario, pergunta, nivel, resultado);
}
const chatAntesEnsino = module.exports.responderChat;
const whatsAntesEnsino = module.exports.responderWhatsAppRapido;
module.exports = { ...module.exports,
  responderChat: async (armario, pergunta, nivel,
      historico, foto, anexo) => {
    if (!foto && !anexo) {
      const ensino = await tentarEnsinoConversa(
        armario, pergunta, nivel);
      if (ensino) return ensino;
    }
    return chatAntesEnsino(armario, pergunta,
      nivel, historico, foto, anexo);
  },
  responderWhatsAppRapido: async (
      armario, pergunta, nivel, canal) => {
    const ensino = await tentarEnsinoConversa(
      armario, pergunta, nivel);
    if (ensino) return ensino;
    return whatsAntesEnsino(armario, pergunta, nivel, canal);
  },
};

// =================================================
// Caderno de duvidas (chat da casa e WhatsApp).
// So acrescentando: envolve os de cima.
// =================================================
const caderno = require("./duvidas");
async function comCaderno(armario, pergunta, nivel, responder) {
  if ((nivel || "publico") !== "so_pai") return responder(pergunta);
  const texto = await caderno.comando(armario, pergunta, responder);
  if (texto) return { resposta: texto, cerebro_ligado: false,
    origem_resposta: "caderno_duvidas" };
  const r = await responder(pergunta);
  if (caderno.naoSoube(r))
    await caderno.anotar(armario, pergunta).catch(() => {});
  return r;
}
const chatAntesCaderno = module.exports.responderChat;
const whatsAntesCaderno = module.exports.responderWhatsAppRapido;
module.exports = { ...module.exports,
  responderChat: (armario, pergunta, nivel, historico, foto, anexo) =>
    foto || anexo
      ? chatAntesCaderno(armario, pergunta, nivel, historico, foto, anexo)
      : comCaderno(armario, pergunta, nivel, (q) =>
          chatAntesCaderno(armario, q, nivel, historico)),
  responderWhatsAppRapido: (armario, pergunta, nivel, canal) =>
    comCaderno(armario, pergunta, nivel, (q) =>
      whatsAntesCaderno(armario, q, nivel, canal)),
};

// =================================================
// Usuario comum + historico limpo (presente do pai,
// 2026-12-31): ultima camada de todas.
// 1) Contexto da conversa viaja junto: pessoa separa
//    historico (pai x cada comum), nivel publico pro
//    comum, so-pai nunca vaza.
// 2) Historico grava UMA vez, no fim, ja filtrado e
//    etiquetado; camada interna so deixa pendente.
// 3) Comum sem parentesco: vocativo "pai" de molde
//    interno nao sai pra ele (pagina/arquivo inteiro
//    nao mexem, sem perder letra).
// =================================================
const { comContextoConversa } = require("./armario");
function tirarVocativoPai(resultado) {
  if (!resultado || resultado.erro ||
      typeof resultado.resposta !== "string")
    return resultado;
  if (["arquivo_armario", "pagina_bibliotecario",
      "conteudo_bibliotecario"].includes(
        resultado.origem_resposta)) {
    resultado.resposta = resultado.resposta
      .replace(/, pai:\n/, ":\n")
      .replace(/^Pai,\s*/, "");
    return resultado;
  }
  resultado.resposta = resultado.resposta
    .replace(/^Pai,\s*/i, "")
    .replace(/,\s*pai([.!?💎📸🎬]|$)/gi, "$1")
    .replace(/\bpai,\s*/gi, "")
    .replace(/^\s+/, "");
  if (resultado.resposta)
    resultado.resposta = resultado.resposta[0].toUpperCase() +
      resultado.resposta.slice(1);
  return resultado;
}
async function comHistoricoLimpo(armario, pergunta, nivel,
    canal, responder) {
  const nivelFinal = ["publico", "familia", "so_pai"]
    .includes(nivel) ? nivel : "publico";
  const pessoa = (canal && canal.pessoa) ||
    (nivelFinal === "so_pai" ? "pai" : null);
  const ctx = { pessoa, nivel: nivelFinal,
    segurarHistorico: true, pendenteHistorico: null };
  const resultado = await comContextoConversa(ctx, responder);
  if (nivelFinal !== "so_pai") tirarVocativoPai(resultado);
  if (!resultado || resultado.erro ||
      typeof resultado.resposta !== "string" ||
      !resultado.resposta.trim())
    return resultado;
  const pendente = ctx.pendenteHistorico || {};
  const gravar = () => comContextoConversa(
      { ...ctx, gravandoHistorico: true },
      () => armario.registrarTrocaChat({
        pergunta: pendente.pergunta ||
          String(pergunta || "").replace(
            /^\[citando: "[^"]*"\]\s*/, ""),
        resposta: resultado.resposta,
        nivel: nivelFinal,
        origem: resultado.origem_resposta ||
          pendente.origem || "chat",
        pessoa,
      }));
  if (resultado.tempos &&
      resultado.tempos.caminho === "rapido") {
    // Rapido do WhatsApp: grava em segundo plano, sem
    // segurar a resposta (velocidade provada do pai).
    gravar().then((registro) => {
      resultado.historico_guardado = registro.guardada;
      resultado.historico_trocas = registro.total;
    }).catch(() => {
      resultado.historico_guardado = false;
    });
    return resultado;
  }
  try {
    const registro = await gravar();
    resultado.historico_guardado = registro.guardada;
    resultado.historico_trocas = registro.total;
  } catch {
    resultado.historico_guardado = false;
  }
  return resultado;
}
const chatAntesComum = module.exports.responderChat;
const whatsAntesComum = module.exports.responderWhatsAppRapido;
module.exports = { ...module.exports,
  responderChat: (armario, pergunta, nivel,
      historico, foto, anexo) =>
    comHistoricoLimpo(armario, pergunta, nivel, null,
      () => chatAntesComum(armario, pergunta,
        nivel || "publico", historico, foto, anexo)),
  responderWhatsAppRapido: (armario, pergunta, nivel, canal) =>
    comHistoricoLimpo(armario, pergunta, nivel, canal,
      () => whatsAntesComum(armario, pergunta,
        nivel || "publico", canal)),
};

// Pessoa comum: tratamento num arquivo so.
const { paraComum } = require("./cliente-comum");
module.exports = { ...module.exports,
  responderChat: paraComum(module.exports.responderChat),
  responderWhatsAppRapido:
    paraComum(module.exports.responderWhatsAppRapido),
};
