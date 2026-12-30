// Item 3: chat de teste do armario do Onix.
// Cerebro e personalidade vivem na Casa da Turquesa; aqui so
// busca no armario e chama a Casa quando as variaveis existirem.
// Sem cerebro ligado ou com falha: trechos honestos, sem fingir IA.
const SEGREDO = /(mongodb(\+srv)?:\/\/|api[_-]?key|token|senha|password|cookie|bearer\s)/i;

function limpo(texto) {
  return String(texto || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}
function ehContagem(pergunta) {
  const p = limpo(pergunta);
  return /(quantos|quantas|quais|lista|listar|nomes)/.test(p) &&
    /(livro|documento|arquivo)/.test(p);
}
function ehPedidoImagem(pergunta) {
  return /(capa|imagem|foto)/.test(limpo(pergunta));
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

async function responderChat(armario, pergunta, nivel = "so_pai") {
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
      cerebro_ligado: false, pedacos_usados: 0,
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
