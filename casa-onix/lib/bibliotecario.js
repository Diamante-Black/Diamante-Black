// Bibliotecario da casa do Onix (ordem do pai,
// 2026-12-30): mora DENTRO da casa que ja existe no
// Render, nada de projeto novo, e-mail novo nem
// variavel nova. Arquivo proprio, separado, cuidando
// SO de organizar os armarios: inventario conjunto
// (aqui + Turquesa), contagem de livros/documentos,
// genero, origem certa e formato organizado um por
// linha. Chat e WhatsApp chamam ele; conversa, alma,
// midia e historico continuam nos arquivos deles.
// Usa so as variaveis que ja existem na casa
// (CASA_TURQUESA_URL e DIAMANTE_BLACK_KEY) pra buscar
// o inventario da Casa; sem elas, conta so o armario
// daqui e avisa honesto, sem inventar o resto.

function limpo(texto) {
  return String(texto || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}
function etiquetasDe(doc) {
  const bruto = (doc && (doc.etiquetas || doc.tags ||
    doc.etiqueta)) || [];
  const lista = Array.isArray(bruto) ? bruto
    : String(bruto).split(/[,;]/);
  return lista.map((e) => limpo(e)).filter(Boolean);
}
function temEtiquetaLivro(doc) {
  return etiquetasDe(doc).includes("livro");
}
function ehDocumentoRegras(doc) {
  const texto = limpo([doc.titulo, doc.fonte,
    ...etiquetasDe(doc)].filter(Boolean).join(" "));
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
  // Ficha da Casa pode vir sem formato/etiqueta:
  // documento grande em pedacos/caracteres e livro.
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
function chaveTitulo(nome) {
  return limpo(nome).replace(/[^a-z0-9]+/g, " ").trim();
}
function ehContagem(pergunta) {
  const p = limpo(pergunta);
  const quantos = /(quanto|quantos|quantas|quais|lista|listar|nomes)/.test(p);
  if (!quantos) return false;
  return /(livro|documento|arquivo|armario|turquesa|estoque)/.test(p);
}

// Genero: mapa dos livros conhecidos do armario +
// etiqueta de genero quando houver. Cerebro nao
// inventa rotulo (prova do pai: Sonho E comedia).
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
  // genero + livro/armario/tem, sem frase bonita.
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

// Inventario do armario da Turquesa pela porta que ja
// existe, com as variaveis que ja existem. Quem
// pergunta e o pai (so_pai): junta os niveis que ele
// alcanca, pra livro em familia/publico nao sumir se
// a Casa filtrar nivel exato. Nivel menor continua
// so no nivel dele, sem vazar so_pai.
async function buscarInventarioCasaNivel(nivel) {
  const base = process.env.CASA_TURQUESA_URL;
  const chave = process.env.DIAMANTE_BLACK_KEY;
  if (!base || !chave) return null;
  const espera = Number(process.env.CASA_DOC_TIMEOUT_MS) || 8000;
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
  if (nivel !== "so_pai")
    return buscarInventarioCasaNivel(nivel);
  const listas = await Promise.all([
    buscarInventarioCasaNivel("so_pai"),
    buscarInventarioCasaNivel("familia").catch(() => []),
    buscarInventarioCasaNivel("publico").catch(() => []),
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
// Inventario conjunto dos dois armarios como um so:
// dedup so por titulo EXATO normalizado (titulo
// parecido nao engole livro novo), mesmo livro nos
// dois lados conta uma vez com as duas origens,
// etiquetas guardadas pra genero valer dos dois
// lados, origem certa por armario.
async function inventarioConjunto(docs, nivel) {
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
      atual.livro = atual.livro || ehLivro(doc);
      for (const e of etiquetasDe(doc))
        if (!atual.etiquetas.includes(e))
          atual.etiquetas.push(e);
    } else {
      juntos.push({
        nome, chave, origens: [origem],
        livro: ehLivro(doc),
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
function secaoOrganizada(emoji, titulo, lista, inicio,
    linha) {
  const linhas = [emoji + " " + titulo + ":"];
  if (!lista.length) linhas.push("nenhum ainda");
  lista.forEach((d, i) =>
    linhas.push(linha(d, inicio + i)));
  return linhas.join("\n");
}
function avisoTurquesa(inv) {
  return "\n\n⚠️ O armário da Turquesa não respondeu agora" +
    (inv.falhaCasa ? " (" + inv.falhaCasa + ")" : "") +
    ", então essa conta é só daqui, sem inventar o resto.";
}
// Contagem organizada: titulo com total e emoji, um
// livro por linha numerado, separado por armario
// (🏠 aqui, 💎 Turquesa), linha em branco entre as
// secoes. Nada "batalhado".
async function responderContagem(armario, pergunta, nivel) {
  const docs = await armario.documentosPorNivel(nivel);
  const p = limpo(pergunta);
  const querLivros = /livro/.test(p) ||
    !/(documento|arquivo)/.test(p);
  const inv = await inventarioConjunto(docs, nivel);
  const escolhidos = querLivros ? inv.livros : inv.todos;
  const daqui = querLivros ? inv.livrosOnix : inv.docsOnix;
  const deLa = querLivros ? inv.livrosCasa : inv.docsCasa;
  const rotulo = querLivros
    ? (escolhidos.length === 1 ? "livro" : "livros")
    : (escolhidos.length === 1
      ? "documento" : "documentos");
  const icone = querLivros ? "📚" : "📄";
  const linha = (d, numero) => numero + ". " + d.nome;
  let resposta;
  if (inv.casaRespondeu) {
    resposta = icone + " " + escolhidos.length + " " +
      rotulo + " no total, pai:\n\n" +
      secaoOrganizada("🏠",
        "Aqui no meu armário são " + daqui.length,
        daqui, 1, linha) +
      "\n\n" +
      secaoOrganizada("💎",
        "E na Turquesa são " + deLa.length,
        deLa, daqui.length + 1, linha);
  } else {
    resposta = icone + " " + escolhidos.length + " " +
      rotulo + " aqui no meu armário, pai:\n\n" +
      secaoOrganizada("🏠",
        "Aqui no meu armário são " + daqui.length,
        daqui, 1, linha) +
      avisoTurquesa(inv);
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
        generos: d.generos || [],
      })),
      documentos: inv.todos.map((d) => ({
        nome: d.nome, origens: d.origens, livro: d.livro,
      })),
    },
  };
}
function linhaLivroGenero(d, numero) {
  const generos = (d.generos || [])
    .map((g) => generoInfo(g).rotulo).join(", ");
  return numero + ". " + d.nome +
    (generos ? " (" + generos + ")" : "");
}
// Pergunta de genero organizada do mesmo jeito. Sem
// livro do genero: honesto, listando o que tem por
// genero, sem inventar.
async function responderGenero(armario, pergunta, nivel) {
  const genero = generoPedido(pergunta);
  const info = generoInfo(genero);
  const docs = await armario.documentosPorNivel(nivel);
  const inv = await inventarioConjunto(docs, nivel);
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
      secaoOrganizada("🏠",
        "Aqui no meu armário são " + daqui.length,
        daqui, 1, linhaLivroGenero);
    if (inv.casaRespondeu)
      resposta += "\n\n" + secaoOrganizada("💎",
        "E na Turquesa são " + deLa.length,
        deLa, daqui.length + 1, linhaLivroGenero);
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
    const registro = await armario.registrarTrocaChat({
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

module.exports = {
  ehContagem,
  ehLivro,
  ehDocumentoRegras,
  nomeBonito,
  etiquetasDe,
  generoPedido,
  ehPerguntaGenero,
  generosDoLivro,
  generoInfo,
  inventarioConjunto,
  responderContagem,
  responderGenero,
};
