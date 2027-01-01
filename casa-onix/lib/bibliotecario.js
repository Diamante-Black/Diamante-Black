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
  // Arquivo de codigo, mesmo grande, nao e livro
  // (comparacao com codigo do irmao, 2026-12-30).
  if (/\.(js|mjs|cjs|ts|jsx|tsx|html|htm|css|py|php|java|kt|c|cpp|h|sh|yml|yaml|xml|sql|go|rs)$/i
      .test(String(doc.fonte || doc.titulo || ""))) return false;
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
  const tetoInv = { publico: 0, familia: 1,
    so_pai: 2 }[nivel] ?? 0;
  const entrar = (doc, origem) => {
    // Defesa: titulo acima do nivel nao entra, mesmo
    // se a Casa devolver lista maior que o pedido.
    if (doc.nivel && ({ publico: 0, familia: 1,
        so_pai: 2 }[doc.nivel] ?? 2) > tetoInv) return;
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
    const ctxBib = contextoAtual();
    let registro;
    if (ctxBib.segurarHistorico &&
        !ctxBib.gravandoHistorico) {
      ctxBib.pendenteHistorico = { pergunta, resposta,
        nivel, origem: resultado.origem_resposta };
      registro = { guardada: true, pendente: true,
        total: 0 };
    } else {
      registro = await armario.registrarTrocaChat({
        pergunta, resposta, nivel,
        origem: resultado.origem_resposta,
      });
    }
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

// =================================================
// Busca de CONTEUDO de livro (reclamacao do pai,
// 2026-12-30: "Diamante Black nao usa o MongoDB, nao
// pega nada que pedir la, coloquei 7 livros, ele nem
// pega a primeira pagina").
//
// Causa provada com os PDFs reais dele: a busca
// antiga contava quantas palavras da pergunta
// apareciam no TITULO+texto de cada pedaco. Palavra
// do titulo ("crime", "castigo", "pequeno") da o
// mesmo ponto pra TODOS os pedacos do livro, e
// palavra generica da pergunta ("primeira",
// "pagina", "final", "manda") mandava no resultado:
// "final do Crime" trazia pedaco do meio, "primeira
// pagina do Pequeno Principe" trazia pedaco 3 e 17,
// nunca a primeira pagina. O cerebro recebia trecho
// errado e respondia do conhecimento dele ou dizia
// que nao tinha: pro pai, "nao pega nada".
//
// Conserto do bibliotecario, so acrescentando:
// 1) identifica QUAL livro ele pediu (titulo/autor/
//    personagem conhecido, mesmo com titulo quebrado
//    tipo "Pr Ncipe");
// 2) entende a intencao: primeira pagina/comeco vai
//    pros pedacos de ordem menor, final/ultima pagina
//    pros de ordem maior, resumo amostra comeco+
//    meio+fim, trecho/personagem/tema pontua por
//    FREQUENCIA no texto (palavra do titulo e palavra
//    generica nao contam);
// 3) devolve trechos com titulo e ordem pro cerebro
//    responder usando eles; nao achou, honesto.
// Livro que so esta na Turquesa: avisa a origem e o
// chat chama a Casa (busca conjunta de la) sem fingir
// trecho daqui.
// =================================================
const PARADAS_CONTEUDO = new Set((
  "me manda mostre mostra traz envia passa ai qual quais quem onde " +
  "quando como sobre livro livros documento documentos voce tem " +
  "primeira primeiro ultima ultimo pagina paginas final comeco " +
  "inicio abertura trecho trechos resume resumo resumir fala " +
  "falar conta contar acontece aconteceu historia autor " +
  "personagem personagens principal protagonistas dele dela " +
  "desse dessa deste desta nesse nessa neste nesta pra para " +
  "porque quero saber diz diga le ler leitura capitulo parte " +
  "que os as um uma uns umas dos das nos nas pelo pela pelos " +
  "pelas com sem foi ser sao era esta esse essa isso isto " +
  "dele dela deles delas meu minha seu sua teu tua pai " +
  "diamante black armario turquesa onix casa"
).split(/\s+/));
const PERSONAGENS_CONHECIDOS = [
  ["raskolnikov", "crime e castigo"],
  ["sonia", "crime e castigo"],
  ["sancho", "dom quixote"],
  ["dulcineia", "dom quixote"],
  ["raposa", "pequeno principe"],
  ["principezinho", "pequeno principe"],
  ["elizabeth bennet", "orgulho e preconceito"],
  ["mr darcy", "orgulho e preconceito"],
  ["darcy", "orgulho e preconceito"],
  ["jonathan harker", "dracula"],
  ["van helsing", "dracula"],
  ["ulisses", "odisseia"],
  ["odisseu", "odisseia"],
  ["penelope", "odisseia"],
  ["puck", "sonho de uma noite de verao"],
  ["oberon", "sonho de uma noite de verao"],
  ["titania", "sonho de uma noite de verao"],
];
function palavrasConteudo(texto) {
  return limpo(texto).split(/[^a-z0-9]+/)
    .filter((p) => p.length > 2);
}
function colado(texto) {
  return limpo(texto).replace(/[^a-z0-9]+/g, "");
}
function intencaoConteudo(pergunta) {
  const p = limpo(pergunta)
    .replace(/^\[citando: "[^"]*"\]\s*/, "");
  if (/(primeira pagina|comeco|inicio|abertura|primeiro capitulo|como comeca)/.test(p))
    return "inicio";
  if (/(ultima pagina|final|desfecho|como termina|como acaba|fim do|fim da)/.test(p))
    return "fim";
  if (/(resume|resumo|resumir|sintese)/.test(p))
    return "resumo";
  if (/(trecho|passagem|citacao|pedaco do livro|le ai|le pra mim)/.test(p))
    return "trecho";
  return "tema";
}
// Livro pedido: casa palavra do titulo/autor (mesmo
// quebrado, comparando colado) e personagem conhecido.
function identificarLivro(pergunta, livros) {
  const p = limpo(pergunta);
  const pColado = colado(pergunta);
  const palavrasP = new Set(palavrasConteudo(pergunta));
  let melhor = null;
  for (const livro of livros || []) {
    const nome = livro.nome || livro.titulo || "";
    const palavrasNome = palavrasConteudo(nome)
      .filter((w) => !["autor", "de", "do", "da", "e", "o", "a"].includes(w));
    let pontos = 0;
    for (const w of palavrasNome) {
      if (palavrasP.has(w)) pontos += w.length >= 6 ? 3 : 2;
      else if (w.length >= 5 && pColado.includes(colado(w)))
        pontos += 3;
    }
    // Titulo quebrado guardado ("Pr Ncipe"): o nome
    // bonito ja volta inteiro, mas garante pelo colado.
    if (colado(nome).length >= 8 &&
        pColado.includes(colado(nome).slice(0, 24)))
      pontos += 4;
    for (const [personagem, trechoTitulo] of PERSONAGENS_CONHECIDOS)
      if (p.includes(personagem) &&
          limpo(nome).includes(trechoTitulo))
        pontos += 5;
    if (pontos >= 3 && (!melhor || pontos > melhor.pontos))
      melhor = { livro, pontos };
  }
  return melhor ? melhor.livro : null;
}
function ehPerguntaConteudo(pergunta) {
  const p = limpo(pergunta)
    .replace(/^\[citando: "[^"]*"\]\s*/, "");
  if (!p.trim()) return false;
  if (ehContagem(p) || ehPerguntaGenero(p)) return false;
  const intencao = intencaoConteudo(p);
  const titulosConhecidos = [
    "pequeno principe", "crime e castigo", "dom quixote",
    "sonho de uma noite", "orgulho e preconceito",
    "dracula", "odisseia", "shakespeare", "cervantes",
    "dostoievski", "jane austen", "bram stoker", "homero",
    "saint exupery",
  ];
  const citaLivro = titulosConhecidos.some((t) => p.includes(t)) ||
    PERSONAGENS_CONHECIDOS.some(([personagem]) =>
      p.includes(personagem));
  if (citaLivro &&
      /(primeira|ultima|pagina|final|comeco|inicio|trecho|resume|resumo|quem|qual|como|onde|quando|fala|conta|acontece|personagem|historia|capitulo|parte|le |manda|mostra)/.test(p))
    return true;
  if (intencao !== "tema" &&
      /(livro|historia|pagina|capitulo)/.test(p))
    return true;
  return false;
}
function contarOcorrencias(textoLimpo, termo) {
  let total = 0, pos = 0;
  while (total < 6) {
    const achou = textoLimpo.indexOf(termo, pos);
    if (achou < 0) break;
    total += 1;
    pos = achou + termo.length;
  }
  return total;
}
// Busca os trechos certos nos pedacos daqui. Devolve
// { livro, intencao, trechos, casaRespondeu } com
// trechos [{titulo, trecho, ordem, nivel}] prontos
// pro contexto_onix. Sem trecho inventado: se o livro
// so esta na Turquesa, trechos vem vazio e a origem
// diz onde ele esta.
async function buscarTrechosLivro(armario, pergunta,
    nivel = "publico", limite = 6) {
  // Armario sem os metodos novos (teste antigo com
  // armario falso): cai pra busca que ele tiver, sem
  // derrubar a conversa.
  if (typeof armario.documentosPorNivel !== "function" ||
      typeof armario.paraCadaPedaco !== "function") {
    const achados = typeof armario.buscarInteiro === "function"
      ? (await armario.buscarInteiro(pergunta, nivel, limite)
          .catch(() => ({ achados: [] }))).achados || []
      : [];
    return { livro: null, origens: [],
      intencao: intencaoConteudo(pergunta),
      trechos: achados.slice(0, limite).map((a) => ({
        titulo: a.titulo,
        trecho: String(a.trecho || "").slice(0, 2000),
        ordem: a.ordem, nivel: a.nivel })),
      total_pedacos_livro: 0, casaRespondeu: false };
  }
  const docs = await armario.documentosPorNivel(nivel);
  const inv = await inventarioConjunto(docs, nivel);
  let livro = identificarLivro(pergunta, inv.livros);
  if (!livro) {
    // Livro conhecido pedido mas fora do inventario
    // (ex. Dracula sem a Casa responder): NUNCA buscar
    // em qualquer outro livro e fingir que e ele.
    const p = limpo(pergunta);
    const conhecido = [
      ["pequeno principe", "O Pequeno Príncipe"],
      ["crime e castigo", "Crime e Castigo"],
      ["dom quixote", "Dom Quixote"],
      ["sonho de uma noite", "Sonho de Uma Noite de Verão"],
      ["orgulho e preconceito", "Orgulho e Preconceito"],
      ["dracula", "Drácula"], ["odisseia", "Odisseia"],
    ].find(([trecho]) => p.includes(trecho)) ||
      PERSONAGENS_CONHECIDOS
        .filter(([personagem]) => p.includes(personagem))
        .map(([, trecho]) => [trecho, nomeBonito(trecho)])[0];
    if (conhecido)
      return { livro: conhecido[1], origens: [],
        intencao: intencaoConteudo(pergunta), trechos: [],
        total_pedacos_livro: 0,
        casaRespondeu: inv.casaRespondeu };
  }
  const intencao = intencaoConteudo(pergunta);
  const tetoNivel = { publico: 0, familia: 1, so_pai: 2 }[nivel] ?? 0;
  const docLocal = livro
    ? docs.find((d) =>
        chaveTitulo(nomeBonito(d.titulo)) === livro.chave)
    : null;
  const termos = [...new Set(palavrasConteudo(pergunta))]
    .filter((t) => !PARADAS_CONTEUDO.has(t))
    .filter((t) => !livro ||
      !palavrasConteudo(livro.nome).includes(t));
  const candidatos = [];
  await armario.paraCadaPedaco((pedaco) => {
    if (({ publico: 0, familia: 1, so_pai: 2 }[pedaco.nivel] ?? 2) > tetoNivel)
      return;
    if (docLocal && pedaco.documento_id !== docLocal.id &&
        chaveTitulo(nomeBonito(pedaco.titulo)) !== livro.chave)
      return;
    if (livro && !docLocal) return;
    const textoLimpo = limpo(pedaco.texto);
    let pontos = 0, distintos = 0;
    for (const termo of termos) {
      const vezes = contarOcorrencias(textoLimpo, termo);
      if (vezes) { distintos += 1; pontos += vezes; }
    }
    candidatos.push({
      titulo: pedaco.titulo, texto: pedaco.texto,
      ordem: pedaco.ordem, nivel: pedaco.nivel,
      pontos, distintos,
    });
  });
  candidatos.sort((a, b) => a.ordem - b.ordem);
  // Sinopse/credito da edicao nao e conteudo do livro:
  // se sobra pedaco de verdade, eles saem da frente.
  const uteis = candidatos.filter((c) =>
    !/(sinopse de|infolivros|projeto aldus|info livros)/i
      .test(c.texto.slice(0, 400)));
  if (uteis.length > limite) candidatos.splice(0,
    candidatos.length, ...uteis);
  const total = candidatos.length;
  let escolhidos = [];
  if (total) {
    if (intencao === "inicio") {
      escolhidos = candidatos.slice(0, limite);
    } else if (intencao === "fim") {
      escolhidos = candidatos.slice(-limite);
    } else if (intencao === "resumo") {
      const meio = Math.max(0, Math.floor(total / 2) - 1);
      escolhidos = [...candidatos.slice(0, 2),
        ...candidatos.slice(meio, meio + 2),
        ...candidatos.slice(-2)];
    } else {
      const comPontos = candidatos
        .filter((c) => c.pontos > 0)
        .sort((a, b) => b.distintos - a.distintos ||
          b.pontos - a.pontos || a.ordem - b.ordem);
      escolhidos = comPontos.slice(0, limite);
      if (!escolhidos.length && livro)
        escolhidos = candidatos.slice(0, limite);
      escolhidos.sort((a, b) => a.ordem - b.ordem);
    }
  }
  const vistos = new Set();
  const trechos = escolhidos.filter((c) => {
    const chave = c.titulo + "|" + c.ordem;
    if (vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  }).slice(0, limite).map((c) => ({
    // Titulo original guardado: e ele que a Casa
    // reconhece; nome bonito e so pra exibicao.
    titulo: c.titulo,
    trecho: String(c.texto || "").slice(0, 2000),
    ordem: c.ordem, nivel: c.nivel,
  }));
  return {
    livro: livro ? livro.nome : null,
    origens: livro ? livro.origens : [],
    intencao, trechos,
    total_pedacos_livro: docLocal ? total : 0,
    casaRespondeu: inv.casaRespondeu,
  };
}
module.exports = {
  ...module.exports,
  ehPerguntaConteudo,
  intencaoConteudo,
  identificarLivro,
  buscarTrechosLivro,
};

// =================================================
// Pagina de verdade (teste do pai, 2026-12-30): ele
// pediu pagina 5/50 do Pequeno Principe e trecho da
// pagina 5 de qualquer livro; o cerebro fugiu ou
// mandou trecho de outra pagina carimbado como 5.
// Agora pedido de pagina e DETERMINISTICO: pega o
// pedaco com pagina marcada no Mongo e entrega, sem
// cerebro chutar. Livro antigo sem pagina marcada:
// honesto, sem fingir pagina exata, caminho e
// reenviar o PDF pela aba Arquivo pra marcar.
// =================================================
function paginaPedida(pergunta) {
  const p = limpo(pergunta)
    .replace(/^\[citando: "[^"]*"\]\s*/, "");
  const achou = p.match(/pagina\s*(?:numero\s*)?(\d{1,5})/);
  if (!achou) return null;
  if (!/(manda|mostra|traz|passa|trecho|texto|le |ler|quero|qual|procurar|procura|pagina toda|pagina inteira|pagina completa)/.test(p))
    return null;
  return {
    pagina: Number(achou[1]),
    toda: /(pagina toda|pagina inteira|pagina completa|toda a pagina|inteira)/.test(p),
    linhas: (() => {
      const m = p.match(/(\d{1,2})\s*linhas?/);
      return m ? Math.min(Number(m[1]), 20) : 0;
    })(),
  };
}
function trechoDaPagina(texto, pedido) {
  const limpoTexto = String(texto || "")
    .replace(/\s+/g, " ").trim();
  if (pedido.toda) return limpoTexto;
  if (pedido.linhas) {
    const frases = limpoTexto.match(/[^.!?…]+[.!?…]+/g) ||
      [limpoTexto];
    return frases.slice(0, pedido.linhas).join(" ").trim();
  }
  return limpoTexto.slice(0, 900);
}
async function responderPagina(armario, pergunta,
    nivel = "publico") {
  const pedido = paginaPedida(pergunta);
  if (!pedido) return null;
  if (typeof armario.documentosPorNivel !== "function" ||
      typeof armario.paraCadaPedaco !== "function")
    return null;
  const docs = await armario.documentosPorNivel(nivel);
  const inv = await inventarioConjunto(docs, nivel);
  let livro = identificarLivro(pergunta, inv.livros);
  const tetoNivel = { publico: 0, familia: 1, so_pai: 2 }[nivel] ?? 0;
  // Pedacos locais por documento, so dos livros.
  const porDoc = new Map();
  await armario.paraCadaPedaco((pedaco) => {
    if (({ publico: 0, familia: 1, so_pai: 2 }[pedaco.nivel] ?? 2) > tetoNivel)
      return;
    if (!porDoc.has(pedaco.documento_id))
      porDoc.set(pedaco.documento_id, []);
    porDoc.get(pedaco.documento_id).push(pedaco);
  });
  const docDe = (l) => l ? docs.find((d) =>
    chaveTitulo(nomeBonito(d.titulo)) === l.chave) : null;
  let doc = docDe(livro);
  if (!livro) {
    // "qualquer livro pagina 5": escolhe o primeiro
    // livro daqui com pagina marcada que tenha a pagina;
    // se nenhum tem marcada, o primeiro livro daqui, pra
    // responder honesto com nome.
    const locais = inv.livros
      .map((l) => ({ l, d: docDe(l) })).filter((x) => x.d);
    const comPagina = locais.find(({ d }) =>
      (porDoc.get(d.id) || [])
        .some((p) => p.pagina === pedido.pagina));
    const escolhido = comPagina || locais[0];
    if (escolhido) { livro = escolhido.l; doc = escolhido.d; }
  }
  const base = {
    pedacos_usados: 0,
    documentos_usados: livro ? [livro.nome] : [],
    origem_resposta: "pagina_bibliotecario",
    livro_pedido: livro ? livro.nome : null,
    pagina_pedida: pedido.pagina,
    cerebro_ligado: false, pesquisa: null,
  };
  if (!livro || !doc) {
    const soCasa = livro && livro.origens.includes("Casa");
    return { ...base, resposta: soCasa
      ? "Pai, " + livro.nome + " tá no armário da " +
        "Turquesa, não aqui no meu — sem fingir página " +
        "daqui. Coloca ele aqui também ou pergunta lá."
      : "Não achei esse livro nos armários, pai, sem " +
        "inventar página. Me fala o nome do livro que " +
        "eu procuro de novo." };
  }
  const pedacos = (porDoc.get(doc.id) || [])
    .sort((a, b) => a.ordem - b.ordem);
  const marcados = pedacos.filter((p) => p.pagina);
  const totalPaginas = doc.total_paginas ||
    (marcados.length
      ? Math.max(...marcados.map((p) => p.pagina)) : null);
  if (!marcados.length)
    return { ...base, total_paginas: totalPaginas,
      resposta: "Pai, " + livro.nome + " entrou antes " +
        "da marca de página, então não sei a página " +
        pedido.pagina + " exata e não vou fingir. " +
        "Reenvia o PDF dele pela aba Arquivo que eu " +
        "marco as páginas e aí mando a página certa." };
  if (totalPaginas && pedido.pagina > totalPaginas)
    return { ...base, total_paginas: totalPaginas,
      resposta: "Pai, " + livro.nome + " tem " +
        totalPaginas + " páginas no que tá guardado " +
        "aqui — página " + pedido.pagina + " não " +
        "existe nele. Pede uma até " + totalPaginas +
        " que eu mando." };
  const daPagina = marcados
    .filter((p) => p.pagina === pedido.pagina);
  if (!daPagina.length)
    return { ...base, total_paginas: totalPaginas,
      resposta: "Pai, a página " + pedido.pagina + " de " +
        livro.nome + " tá guardada sem texto (página " +
        "de imagem), sem inventar trecho." };
  const textoPagina = daPagina.map((p) => p.texto).join(" ");
  return { ...base,
    pedacos_usados: daPagina.length,
    total_paginas: totalPaginas,
    resposta: "📚 " + livro.nome + " — página " +
      pedido.pagina + (totalPaginas
        ? " de " + totalPaginas : "") + ", pai:\n\n" +
      trechoDaPagina(textoPagina, pedido) };
}

// =================================================
// Bibliotecario Gemini (ordem do pai, 2026-12-30):
// chave SO na variavel GEMINI_API_KEY do Render,
// nunca no codigo/chat/memoria. Sem variavel, honesto
// "sem chave". Teste chama a Gemini de verdade com
// pedido minimo e responde so ok/erro simples, sem
// mostrar a chave. Organizar ficha usa a mesma chave
// e devolve null sem chave ou em falha (nunca finge).
// =================================================
const MODELO_GEMINI = process.env.GEMINI_MODELO ||
  "gemini-flash-latest";
async function chamarGemini(texto, tetoMs = 30000) {
  const chave = process.env.GEMINI_API_KEY;
  if (!chave)
    return { ok: false, sem_chave: true,
      recado: "sem chave: variavel GEMINI_API_KEY " +
        "ainda nao esta no Render" };
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), tetoMs);
  try {
    const r = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/" +
      "models/" + MODELO_GEMINI + ":generateContent",
      { method: "POST", signal: controle.signal,
        headers: { "content-type": "application/json",
          "x-goog-api-key": chave },
        body: JSON.stringify({ contents: [{ parts: [
          { text: String(texto || "").slice(0, 8000) }] }] }) });
    const dados = await r.json().catch(() => ({}));
    if (!r.ok)
      return { ok: false, status: r.status,
        recado: "Gemini respondeu erro " + r.status +
          " (chave nao mostrada)" };
    const resposta = (((dados.candidates || [])[0] || {})
      .content || {}).parts || [];
    return { ok: true, modelo: MODELO_GEMINI,
      texto: resposta.map((p) => p.text || "").join("")
        .trim() };
  } catch (erro) {
    return { ok: false,
      recado: "nao consegui falar com a Gemini agora: " +
        (erro.name === "AbortError"
          ? "demorou demais" : erro.message) };
  } finally { clearTimeout(relogio); }
}
async function testarBibliotecarioGemini() {
  const r = await chamarGemini(
    "Responda apenas: ok", 30000);
  if (!r.ok) return r;
  return { ok: true, modelo: r.modelo,
    recado: "bibliotecario Gemini respondeu de verdade" };
}
async function organizarFichaGemini(titulo, trecho) {
  const r = await chamarGemini(
    "Voce e o bibliotecario. Do livro abaixo, responda " +
    "SO um JSON {\"genero\":\"\",\"etiquetas\":[]} com " +
    "genero em portugues e ate 5 etiquetas curtas.\n" +
    "Titulo: " + String(titulo || "").slice(0, 200) +
    "\nTrecho: " + String(trecho || "").slice(0, 3000));
  if (!r.ok) return null;
  try {
    const achou = r.texto.match(/\{[\s\S]*\}/);
    return achou ? JSON.parse(achou[0]) : null;
  } catch { return null; }
}
module.exports = { ...module.exports,
  paginaPedida, responderPagina,
  chamarGemini, testarBibliotecarioGemini,
  organizarFichaGemini };

// =================================================
// DUAS Gemini (ordem do pai, 2026-12-30: "Faz um
// codigo de 2 ai... faz o teste das suas / Duas").
// Primeira chave: variavel GEMINI_API_KEY do Render.
// Segunda chave: variavel GEMINI_API_KEY_2 do Render,
// reserva: se a primeira faltar, falhar ou limitar,
// a segunda entra no uso. Valor de chave nunca aparece
// em resposta, log ou codigo: so o nome da variavel e
// qual das duas respondeu. Porta admin de teste testa
// as DUAS separadamente e diz ok/erro de cada uma em
// portugues simples. Redefinicoes abaixo vencem as de
// cima (padrao da casa: codigo so cresce).
// =================================================
function chavesGemini() {
  // O pai ja colocou as duas no Render vindas da
  // Turquesa e respondeu "1 2" pros nomes: primeira
  // aceita GEMINI_API_KEY ou GEMINI_API_KEY_1, segunda
  // e GEMINI_API_KEY_2. Testa do jeito que ja esta la,
  // sem ele precisar renomear nada. O recado diz qual
  // nome de variavel foi achado (valor nunca aparece).
  const primeiraVariavel = process.env.GEMINI_API_KEY
    ? "GEMINI_API_KEY"
    : "GEMINI_API_KEY_1";
  return [
    { qual: "primeira", variavel: primeiraVariavel,
      chave: process.env.GEMINI_API_KEY ||
        process.env.GEMINI_API_KEY_1 || "" },
    { qual: "segunda", variavel: "GEMINI_API_KEY_2",
      chave: process.env.GEMINI_API_KEY_2 || "" },
  ];
}
async function chamarGeminiComChave(texto, tetoMs, info) {
  if (!info.chave)
    return { ok: false, sem_chave: true, qual: info.qual,
      variavel: info.variavel,
      recado: "sem chave: variavel " + info.variavel +
        " ainda nao esta no Render" };
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), tetoMs);
  try {
    const r = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/" +
      "models/" + MODELO_GEMINI + ":generateContent",
      { method: "POST", signal: controle.signal,
        headers: { "content-type": "application/json",
          "x-goog-api-key": info.chave },
        body: JSON.stringify({ contents: [{ parts: [
          { text: String(texto || "").slice(0, 8000) }] }] }) });
    const dados = await r.json().catch(() => ({}));
    if (!r.ok)
      return { ok: false, status: r.status,
        qual: info.qual, variavel: info.variavel,
        recado: "Gemini respondeu erro " + r.status +
          " na " + info.qual + " chave (" +
          info.variavel + ", valor nao mostrado)" };
    const resposta = (((dados.candidates || [])[0] || {})
      .content || {}).parts || [];
    return { ok: true, modelo: MODELO_GEMINI,
      qual: info.qual, variavel: info.variavel,
      texto: resposta.map((p) => p.text || "").join("")
        .trim() };
  } catch (erro) {
    return { ok: false, qual: info.qual,
      variavel: info.variavel,
      recado: "nao consegui falar com a Gemini na " +
        info.qual + " chave agora: " +
        (erro.name === "AbortError"
          ? "demorou demais" : erro.message) };
  } finally { clearTimeout(relogio); }
}
async function chamarGemini(texto, tetoMs = 30000) {
  const [primeira, segunda] = chavesGemini();
  if (!primeira.chave && !segunda.chave)
    return { ok: false, sem_chave: true,
      recado: "sem chave: variaveis GEMINI_API_KEY " +
        "(ou GEMINI_API_KEY_1) e GEMINI_API_KEY_2 " +
        "ainda nao estao no Render" };
  let ultimaFalha = null;
  for (const info of [primeira, segunda]) {
    if (!info.chave) continue;
    const r = await chamarGeminiComChave(texto, tetoMs, info);
    if (r.ok)
      return { ...r,
        reserva_usada: info.qual === "segunda" &&
          Boolean(primeira.chave) };
    ultimaFalha = r;
  }
  return ultimaFalha;
}
async function testarBibliotecarioGemini() {
  const [primeira, segunda] = chavesGemini();
  const testarUma = async (info) => {
    const r = await chamarGeminiComChave(
      "Responda apenas: ok", 30000, info);
    return r.ok
      ? { ok: true, qual: info.qual,
          variavel: info.variavel, modelo: r.modelo,
          recado: info.qual + " chave (" + info.variavel +
            ") respondeu de verdade" }
      : { ok: false, qual: info.qual,
          variavel: info.variavel,
          sem_chave: Boolean(r.sem_chave),
          status: r.status || null, recado: r.recado };
  };
  const resultadoPrimeira = await testarUma(primeira);
  const resultadoSegunda = await testarUma(segunda);
  const algumaOk = resultadoPrimeira.ok || resultadoSegunda.ok;
  return {
    ok: algumaOk,
    sem_chave: !primeira.chave && !segunda.chave,
    modelo: algumaOk ? MODELO_GEMINI : null,
    primeira: resultadoPrimeira,
    segunda: resultadoSegunda,
    recado: "primeira chave: " +
      (resultadoPrimeira.ok ? "ok" : "erro") +
      "; segunda chave: " +
      (resultadoSegunda.ok ? "ok" : "erro"),
  };
}
module.exports = { ...module.exports,
  chavesGemini, chamarGeminiComChave,
  chamarGemini, testarBibliotecarioGemini };

// =================================================
// Diagnostico Gemini (pai trocou as chaves, teste deu
// erro nas duas, 2026-12-30): mostrar codigo HTTP e
// motivo curto em portugues simples, nunca valor.
// Tambem limpa espaco/aspas colados junto da chave no
// Render e, se o modelo der 404, tenta modelo flash
// conhecido antes de desistir. So acrescentando:
// redefinicoes abaixo vencem as de cima.
// =================================================
function motivoGemini(status, dados) {
  const bruto = String(((dados || {}).error || {}).message || "");
  const limpo = bruto
    .replace(/AIza[0-9A-Za-z_-]+/g, "[chave]")
    .replace(/AQ\.[A-Za-z0-9_-]+/g, "[chave]")
    .slice(0, 140);
  if (status === 400) return "pedido recusado (400)" +
    (limpo ? ": " + limpo : "");
  if (status === 401 || status === 403)
    return "chave recusada pela Google (" + status + ")" +
      (limpo ? ": " + limpo : "");
  if (status === 404) return "modelo nao achado (404)" +
    (limpo ? ": " + limpo : "");
  if (status === 429) return "limite/cota estourado (429)" +
    (limpo ? ": " + limpo : "");
  if (status >= 500) return "Google falhou do lado dela (" +
    status + ")";
  return "erro " + status + (limpo ? ": " + limpo : "");
}
const MODELOS_RESERVA = ["gemini-2.5-flash",
  "gemini-2.5-flash-lite"];
async function chamarGeminiComChave(texto, tetoMs, info) {
  const chave = String(info.chave || "").trim()
    .replace(/^["']|["']$/g, "").trim();
  if (!chave)
    return { ok: false, sem_chave: true, qual: info.qual,
      variavel: info.variavel, codigo: null,
      recado: "sem chave: variavel " + info.variavel +
        " ainda nao esta no Render" };
  const modelos = [MODELO_GEMINI,
    ...MODELOS_RESERVA.filter((m) => m !== MODELO_GEMINI)];
  let ultima = null;
  for (const modelo of modelos) {
    const controle = new AbortController();
    const relogio = setTimeout(() => controle.abort(), tetoMs);
    try {
      const r = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/" +
        "models/" + modelo + ":generateContent",
        { method: "POST", signal: controle.signal,
          headers: { "content-type": "application/json",
            "x-goog-api-key": chave },
          body: JSON.stringify({ contents: [{ parts: [
            { text: String(texto || "").slice(0, 8000) }] }] }) });
      const dados = await r.json().catch(() => ({}));
      if (r.ok) {
        const resposta = (((dados.candidates || [])[0] || {})
          .content || {}).parts || [];
        return { ok: true, modelo, qual: info.qual,
          variavel: info.variavel, codigo: 200,
          texto: resposta.map((p) => p.text || "").join("")
            .trim() };
      }
      ultima = { ok: false, status: r.status,
        codigo: r.status, qual: info.qual,
        variavel: info.variavel, modelo,
        motivo: motivoGemini(r.status, dados),
        recado: info.qual + " chave (" + info.variavel +
          "): " + motivoGemini(r.status, dados) };
      if (r.status !== 404) return ultima;
    } catch (erro) {
      return { ok: false, qual: info.qual,
        variavel: info.variavel, codigo: null,
        motivo: erro.name === "AbortError"
          ? "demorou demais" : "sem falar com a Google",
        recado: info.qual + " chave (" + info.variavel +
          "): " + (erro.name === "AbortError"
            ? "demorou demais" : "sem falar com a Google") };
    } finally { clearTimeout(relogio); }
  }
  return ultima;
}
async function chamarGemini(texto, tetoMs = 30000) {
  const [primeira, segunda] = chavesGemini();
  if (!String(primeira.chave).trim() &&
      !String(segunda.chave).trim())
    return { ok: false, sem_chave: true,
      recado: "sem chave: variaveis GEMINI_API_KEY_1 e " +
        "GEMINI_API_KEY_2 ainda nao estao no Render" };
  let ultimaFalha = null;
  for (const info of [primeira, segunda]) {
    if (!String(info.chave).trim()) continue;
    const r = await chamarGeminiComChave(texto, tetoMs, info);
    if (r.ok)
      return { ...r, reserva_usada: info.qual === "segunda" &&
        Boolean(String(primeira.chave).trim()) };
    ultimaFalha = r;
  }
  return ultimaFalha;
}
async function testarBibliotecarioGemini() {
  const [primeira, segunda] = chavesGemini();
  const testarUma = async (info) => {
    const r = await chamarGeminiComChave(
      "Responda apenas: ok", 30000, info);
    return r.ok
      ? { ok: true, qual: info.qual, variavel: info.variavel,
          modelo: r.modelo, codigo: 200,
          recado: info.qual + " chave (" + info.variavel +
            ") respondeu de verdade, modelo " + r.modelo }
      : { ok: false, qual: info.qual, variavel: info.variavel,
          sem_chave: Boolean(r.sem_chave),
          status: r.status || null, codigo: r.codigo || null,
          motivo: r.motivo || r.recado, recado: r.recado };
  };
  const resultadoPrimeira = await testarUma(primeira);
  const resultadoSegunda = await testarUma(segunda);
  const algumaOk = resultadoPrimeira.ok || resultadoSegunda.ok;
  return { ok: algumaOk,
    sem_chave: resultadoPrimeira.sem_chave &&
      resultadoSegunda.sem_chave,
    modelo: algumaOk
      ? (resultadoPrimeira.modelo || resultadoSegunda.modelo)
      : null,
    primeira: resultadoPrimeira, segunda: resultadoSegunda,
    recado: "primeira chave: " +
      (resultadoPrimeira.ok ? "ok"
        : "erro " + (resultadoPrimeira.codigo || "")) +
      "; segunda chave: " +
      (resultadoSegunda.ok ? "ok"
        : "erro " + (resultadoSegunda.codigo || "")) };
}
module.exports = { ...module.exports, motivoGemini,
  chamarGeminiComChave, chamarGemini,
  testarBibliotecarioGemini };

// Teste com mais paciencia (2026-12-30, ao vivo): a
// primeira chave estourou 30s sem responder. Teste
// espera 60s e, se demorar demais, tenta mais uma vez
// antes de dizer erro. So acrescentando.
async function testarBibliotecarioGemini() {
  const [primeira, segunda] = chavesGemini();
  const testarUma = async (info) => {
    let r = await chamarGeminiComChave(
      "Responda apenas: ok", 60000, info);
    if (!r.ok && !r.codigo && !r.sem_chave)
      r = await chamarGeminiComChave(
        "Responda apenas: ok", 60000, info);
    return r.ok
      ? { ok: true, qual: info.qual, variavel: info.variavel,
          modelo: r.modelo, codigo: 200,
          recado: info.qual + " chave (" + info.variavel +
            ") respondeu de verdade, modelo " + r.modelo }
      : { ok: false, qual: info.qual, variavel: info.variavel,
          sem_chave: Boolean(r.sem_chave),
          status: r.status || null, codigo: r.codigo || null,
          motivo: r.motivo || r.recado, recado: r.recado };
  };
  const resultadoPrimeira = await testarUma(primeira);
  const resultadoSegunda = await testarUma(segunda);
  const algumaOk = resultadoPrimeira.ok || resultadoSegunda.ok;
  return { ok: algumaOk,
    sem_chave: resultadoPrimeira.sem_chave &&
      resultadoSegunda.sem_chave,
    modelo: algumaOk
      ? (resultadoPrimeira.modelo || resultadoSegunda.modelo)
      : null,
    primeira: resultadoPrimeira, segunda: resultadoSegunda,
    recado: "primeira chave: " +
      (resultadoPrimeira.ok ? "ok"
        : resultadoPrimeira.sem_chave ? "sem chave"
        : "erro " + (resultadoPrimeira.codigo || "tempo")) +
      "; segunda chave: " +
      (resultadoSegunda.ok ? "ok"
        : resultadoSegunda.sem_chave ? "sem chave"
        : "erro " + (resultadoSegunda.codigo || "tempo")) };
}
module.exports = { ...module.exports,
  testarBibliotecarioGemini };

// Rotas de reserva Gemini (pesquisa trazida pelo pai,
// 2026-12-30): se generateContent falhar, lista os
// modelos liberados pra chave (so nomes) e tenta a
// rota nova POST /v1beta/interactions {model, input}.
// Rota principal continua generateContent; reserva so
// entra com prova de resposta. Nunca valor de chave.
const MODELOS_NOVOS = ["gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite", "gemini-3.8-flash"];
async function reservaRotasGemini(info, tetoMs = 30000) {
  const chave = String(info.chave || "").trim()
    .replace(/^["']|["']$/g, "").trim();
  if (!chave) return null;
  const cabecalho = { "content-type": "application/json",
    "x-goog-api-key": chave };
  let modelosLiberados = [];
  try {
    const controle = new AbortController();
    const relogio = setTimeout(() => controle.abort(), tetoMs);
    const r = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models",
      { headers: cabecalho, signal: controle.signal });
    clearTimeout(relogio);
    const dados = await r.json().catch(() => ({}));
    if (r.ok)
      modelosLiberados = (dados.models || [])
        .map((m) => String(m.name || "").replace("models/", ""))
        .filter((n) => /flash/.test(n)).slice(0, 12);
    else return { ok: false, rota: "listar_modelos",
      codigo: r.status, modelos_liberados: [],
      motivo: motivoGemini(r.status, dados) };
  } catch {
    return { ok: false, rota: "listar_modelos",
      codigo: null, modelos_liberados: [],
      motivo: "sem falar com a Google" };
  }
  const candidatos = [...new Set([
    ...MODELOS_NOVOS.filter((m) =>
      modelosLiberados.includes(m)),
    ...modelosLiberados.filter((m) =>
      /flash/.test(m) && !/image|tts|live/.test(m)),
  ])].slice(0, 3);
  for (const modelo of candidatos) {
    try {
      const controle = new AbortController();
      const relogio = setTimeout(() => controle.abort(), tetoMs);
      const r = await fetch(
        "https://generativelanguage.googleapis.com" +
        "/v1beta/interactions",
        { method: "POST", signal: controle.signal,
          headers: cabecalho,
          body: JSON.stringify({ model: modelo,
            input: "Responda apenas: ok" }) });
      clearTimeout(relogio);
      if (r.ok)
        return { ok: true, rota: "interactions", modelo,
          codigo: 200, modelos_liberados: modelosLiberados };
    } catch { /* tenta o proximo modelo */ }
  }
  return { ok: false, rota: "interactions", codigo: null,
    modelos_liberados: modelosLiberados,
    motivo: modelosLiberados.length
      ? "chave lista " + modelosLiberados.length +
        " modelos flash, mas interactions nao respondeu"
      : "chave nao listou modelo flash" };
}
async function testarBibliotecarioGemini() {
  const [primeira, segunda] = chavesGemini();
  const testarUma = async (info) => {
    let r = await chamarGeminiComChave(
      "Responda apenas: ok", 60000, info);
    if (!r.ok && !r.codigo && !r.sem_chave)
      r = await chamarGeminiComChave(
        "Responda apenas: ok", 60000, info);
    if (r.ok)
      return { ok: true, qual: info.qual,
        variavel: info.variavel, modelo: r.modelo,
        rota: "generateContent", codigo: 200,
        recado: info.qual + " chave (" + info.variavel +
          ") respondeu de verdade, modelo " + r.modelo };
    if (r.sem_chave)
      return { ok: false, qual: info.qual,
        variavel: info.variavel, sem_chave: true,
        codigo: null, motivo: r.recado, recado: r.recado };
    const reserva = await reservaRotasGemini(info);
    if (reserva && reserva.ok)
      return { ok: true, qual: info.qual,
        variavel: info.variavel, modelo: reserva.modelo,
        rota: reserva.rota, codigo: 200,
        modelos_liberados: reserva.modelos_liberados,
        recado: info.qual + " chave (" + info.variavel +
          ") respondeu pela rota " + reserva.rota +
          ", modelo " + reserva.modelo };
    return { ok: false, qual: info.qual,
      variavel: info.variavel, sem_chave: false,
      status: r.status || null, codigo: r.codigo || null,
      motivo: r.motivo || r.recado, recado: r.recado,
      reserva: reserva ? { rota: reserva.rota,
        codigo: reserva.codigo,
        motivo: reserva.motivo || null,
        modelos_liberados: reserva.modelos_liberados } : null };
  };
  const resultadoPrimeira = await testarUma(primeira);
  const resultadoSegunda = await testarUma(segunda);
  const algumaOk = resultadoPrimeira.ok || resultadoSegunda.ok;
  const resumo = (x) => x.ok ? "ok (" + x.rota + ")"
    : x.sem_chave ? "sem chave"
    : "erro " + (x.codigo || "tempo");
  return { ok: algumaOk,
    sem_chave: resultadoPrimeira.sem_chave &&
      resultadoSegunda.sem_chave,
    modelo: algumaOk
      ? (resultadoPrimeira.modelo || resultadoSegunda.modelo)
      : null,
    primeira: resultadoPrimeira, segunda: resultadoSegunda,
    recado: "primeira chave: " + resumo(resultadoPrimeira) +
      "; segunda chave: " + resumo(resultadoSegunda) };
}
module.exports = { ...module.exports, reservaRotasGemini,
  testarBibliotecarioGemini };

// =================================================
// Pagina de livro antigo SEM reenvio (prova do pai,
// 2026-12-30 23:27): ele pediu pagina 5 no WhatsApp e
// veio resposta programada "entrou antes da marca,
// reenvia o PDF", sem puxar conteudo nenhum. Furo:
// o livro antigo guardou as paginas JUNTADAS com
// "\n\n" entre elas e fatiadas em pedacos de 2000 na
// ordem do livro. Juntando os pedacos na ordem e
// cortando no "\n\n", as paginas voltam EXATAS —
// conferido nos PDFs reais do pai: Pequeno Principe
// 70 segmentos, pagina 5 identica a do PDF (jiboias);
// Dom Quixote 1543 segmentos, pagina 5 identica
// (Quijana). Entao nada de resposta programada nem
// reenvio: recupera a pagina do que ja esta guardado
// e entrega o trecho real. Pagina alem do total:
// honesto com o total recuperado. So acrescentando:
// o responderPagina de cima fica, este envolve ele.
// =================================================
const responderPaginaSemRecuperar = responderPagina;
async function recuperarPaginasGuardadas(armario, doc) {
  const pedacos = [];
  await armario.paraCadaPedaco((pedaco) => {
    if (pedaco.documento_id === doc.id) pedacos.push(pedaco);
  });
  pedacos.sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  if (!pedacos.length) return [];
  const inteiro = pedacos.map((p) => p.texto || "").join("");
  const segmentos = inteiro.split(/\n\n+/).filter((s) => s.trim());
  // Livro de verdade tem muitas paginas; texto curto com
  // paragrafos nao vira "pagina" inventada.
  return segmentos.length >= 10 ? segmentos : [];
}
async function responderPaginaRecuperando(armario, pergunta,
    nivel = "publico") {
  const resultado = await responderPaginaSemRecuperar(
    armario, pergunta, nivel);
  if (!resultado ||
      !/entrou antes da marca de página/.test(resultado.resposta || ""))
    return resultado;
  const pedido = paginaPedida(pergunta);
  if (!pedido) return resultado;
  const docs = await armario.documentosPorNivel(nivel);
  const doc = docs.find((d) =>
    nomeBonito(d.titulo) === resultado.livro_pedido) ||
    docs.find((d) => chaveTitulo(nomeBonito(d.titulo)) ===
      chaveTitulo(resultado.livro_pedido || ""));
  if (!doc) return resultado;
  const paginas = await recuperarPaginasGuardadas(armario, doc);
  if (!paginas.length) return resultado;
  const totalPaginas = paginas.length;
  // Marca na ficha que as paginas foram recuperadas do
  // guardado (sem reenvio do pai); pedaco nao muda.
  if (typeof armario.atualizarDocumento === "function")
    await armario.atualizarDocumento(doc.id, {
      total_paginas: totalPaginas,
      paginas_recuperadas: true,
    }).catch(() => {});
  if (pedido.pagina > totalPaginas)
    return { ...resultado, total_paginas: totalPaginas,
      resposta: "Pai, " + resultado.livro_pedido + " tem " +
        totalPaginas + " páginas no que tá guardado " +
        "aqui — página " + pedido.pagina + " não " +
        "existe nele. Pede uma até " + totalPaginas +
        " que eu mando." };
  return { ...resultado,
    pedacos_usados: 1,
    total_paginas: totalPaginas,
    pagina_recuperada: true,
    resposta: "📚 " + resultado.livro_pedido + " — página " +
      pedido.pagina + " de " + totalPaginas + ", pai:\n\n" +
      trechoDaPagina(paginas[pedido.pagina - 1], pedido) };
}
module.exports = { ...module.exports,
  responderPagina: responderPaginaRecuperando,
  recuperarPaginasGuardadas };

// =================================================
// Pagina INTEIRA, sem limite (ordem do pai,
// 2026-12-30 23:39): pagina 5 do Pequeno Principe
// veio quase toda, faltou o finalzinho. Causa: o
// trechoDaPagina de cima cortava em 900 letras quando
// ele nao dizia "toda" — a pagina tem 1.166. Regra
// nova: pediu pagina, entrega a pagina INTEIRA, sem
// cortar e sem resumir, no chat e no WhatsApp. So
// corta se ele mesmo pedir N linhas. So acrescentando:
// a funcao de cima fica, esta vence ela.
// =================================================
trechoDaPagina = function trechoDaPaginaInteira(texto, pedido) {
  const limpoTexto = String(texto || "")
    .replace(/\s+/g, " ").trim();
  if (pedido && pedido.linhas) {
    const frases = limpoTexto.match(/[^.!?…]+[.!?…]+/g) ||
      [limpoTexto];
    return frases.slice(0, pedido.linhas).join(" ").trim();
  }
  return limpoTexto;
};
module.exports = { ...module.exports, trechoDaPagina };

// =================================================
// Pagina e trecho DIRETO, sem varrer a biblioteca
// (item 3 do plano, escolha do pai, 2026-12-31):
// antes, pedir a pagina 5 lia TODOS os pedacos de
// TODOS os livros pra montar o mapa por documento;
// com 50 livros isso pesa tempo e memoria. Agora:
// - pagina marcada: consulta direta documento+pagina
//   pelo indice, so volta o texto daquela pagina;
// - "qualquer livro pagina 5": o Mongo diz quais
//   documentos tem a pagina, sem trazer texto;
// - livro antigo sem marca: recupera so os pedacos
//   DAQUELE livro e guarda as paginas em cache
//   pequeno (3 livros), sem reler a cada pedido;
// - trecho de livro: inicio/fim/resumo pegam so as
//   pontas pelo indice de ordem; tema/trecho usa o
//   indice de texto dentro daquele documento.
// Mesmas respostas e honestidade de antes. Armario
// sem os metodos novos (teste antigo): caminho de
// cima continua valendo. So acrescentando.
// =================================================
const responderPaginaVarrendo = module.exports.responderPagina;
const buscarTrechosVarrendo = buscarTrechosLivro;
const cachePaginasRecuperadas = new Map();
async function paginasRecuperadasDireto(armario, doc) {
  const chave = doc.id + "|" + (doc.quantidade_pedacos || 0) +
    "|" + (doc.total_caracteres || 0);
  if (cachePaginasRecuperadas.has(chave))
    return cachePaginasRecuperadas.get(chave);
  const pedacos = await armario.pedacosDoDocumento(doc.id);
  const inteiro = pedacos.map((p) => p.texto || "").join("");
  const segmentos = inteiro.split(/\n\n+/).filter((s) => s.trim());
  const paginas = segmentos.length >= 10 ? segmentos : [];
  // Cache pequeno: no maximo 3 livros recuperados.
  if (cachePaginasRecuperadas.size >= 3)
    cachePaginasRecuperadas.delete(
      cachePaginasRecuperadas.keys().next().value);
  cachePaginasRecuperadas.set(chave, paginas);
  return paginas;
}
async function responderPaginaDireto(armario, pergunta,
    nivel = "publico") {
  const pedido = paginaPedida(pergunta);
  if (!pedido) return null;
  if (typeof armario.pedacosDaPagina !== "function" ||
      typeof armario.resumoPaginasDocumento !== "function" ||
      typeof armario.documentosComPagina !== "function")
    return responderPaginaVarrendo(armario, pergunta, nivel);
  const docs = await armario.documentosPorNivel(nivel);
  const inv = await inventarioConjunto(docs, nivel);
  let livro = identificarLivro(pergunta, inv.livros);
  const docDe = (l) => l ? docs.find((d) =>
    chaveTitulo(nomeBonito(d.titulo)) === l.chave) : null;
  let doc = docDe(livro);
  if (!livro) {
    const locais = inv.livros
      .map((l) => ({ l, d: docDe(l) })).filter((x) => x.d);
    const comPagina = new Set(
      await armario.documentosComPagina(pedido.pagina));
    const escolhido = locais.find(({ d }) =>
      comPagina.has(d.id)) || locais[0];
    if (escolhido) { livro = escolhido.l; doc = escolhido.d; }
  }
  const base = {
    pedacos_usados: 0,
    documentos_usados: livro ? [livro.nome] : [],
    origem_resposta: "pagina_bibliotecario",
    livro_pedido: livro ? livro.nome : null,
    pagina_pedida: pedido.pagina,
    cerebro_ligado: false, pesquisa: null,
  };
  if (!livro || !doc) {
    const soCasa = livro && livro.origens.includes("Casa");
    return { ...base, resposta: soCasa
      ? "Pai, " + livro.nome + " tá no armário da " +
        "Turquesa, não aqui no meu — sem fingir página " +
        "daqui. Coloca ele aqui também ou pergunta lá."
      : "Não achei esse livro nos armários, pai, sem " +
        "inventar página. Me fala o nome do livro que " +
        "eu procuro de novo." };
  }
  const resumo = await armario.resumoPaginasDocumento(doc.id);
  if (!resumo.marcados) {
    // Livro antigo sem marca: recupera do guardado,
    // so os pedacos dele, sem reenvio e sem fingir.
    const paginas = await paginasRecuperadasDireto(armario, doc);
    if (!paginas.length)
      return { ...base,
        total_paginas: doc.total_paginas || null,
        resposta: "Pai, " + livro.nome + " entrou antes " +
          "da marca de página, então não sei a página " +
          pedido.pagina + " exata e não vou fingir. " +
          "Reenvia o PDF dele pela aba Arquivo que eu " +
          "marco as páginas e aí mando a página certa." };
    const totalPaginas = paginas.length;
    if (typeof armario.atualizarDocumento === "function" &&
        doc.total_paginas !== totalPaginas)
      await armario.atualizarDocumento(doc.id, {
        total_paginas: totalPaginas,
        paginas_recuperadas: true,
      }).catch(() => {});
    if (pedido.pagina > totalPaginas)
      return { ...base, total_paginas: totalPaginas,
        resposta: "Pai, " + livro.nome + " tem " +
          totalPaginas + " páginas no que tá guardado " +
          "aqui — página " + pedido.pagina + " não " +
          "existe nele. Pede uma até " + totalPaginas +
          " que eu mando." };
    return { ...base, pedacos_usados: 1,
      total_paginas: totalPaginas, pagina_recuperada: true,
      resposta: "📚 " + livro.nome + " — página " +
        pedido.pagina + " de " + totalPaginas + ", pai:\n\n" +
        trechoDaPagina(paginas[pedido.pagina - 1], pedido) };
  }
  const totalPaginas = doc.total_paginas || resumo.maiorPagina;
  if (totalPaginas && pedido.pagina > totalPaginas)
    return { ...base, total_paginas: totalPaginas,
      resposta: "Pai, " + livro.nome + " tem " +
        totalPaginas + " páginas no que tá guardado " +
        "aqui — página " + pedido.pagina + " não " +
        "existe nele. Pede uma até " + totalPaginas +
        " que eu mando." };
  const daPagina = await armario.pedacosDaPagina(
    doc.id, pedido.pagina);
  if (!daPagina.length)
    return { ...base, total_paginas: totalPaginas,
      resposta: "Pai, a página " + pedido.pagina + " de " +
        livro.nome + " tá guardada sem texto (página " +
        "de imagem), sem inventar trecho." };
  return { ...base, pedacos_usados: daPagina.length,
    total_paginas: totalPaginas,
    resposta: "📚 " + livro.nome + " — página " +
      pedido.pagina + (totalPaginas
        ? " de " + totalPaginas : "") + ", pai:\n\n" +
      trechoDaPagina(
        daPagina.map((p) => p.texto).join(" "), pedido) };
}
function pontuarCandidatos(candidatos, termos) {
  return candidatos.map((pedaco) => {
    const textoLimpo = limpo(pedaco.texto);
    let pontos = 0, distintos = 0;
    for (const termo of termos) {
      const vezes = contarOcorrencias(textoLimpo, termo);
      if (vezes) { distintos += 1; pontos += vezes; }
    }
    return { titulo: pedaco.titulo, texto: pedaco.texto,
      ordem: pedaco.ordem, nivel: pedaco.nivel,
      pontos, distintos };
  });
}
async function buscarTrechosDireto(armario, pergunta,
    nivel = "publico", limite = 6) {
  if (typeof armario.pedacosDoDocumento !== "function" ||
      typeof armario.documentosPorNivel !== "function")
    return buscarTrechosVarrendo(
      armario, pergunta, nivel, limite);
  const docs = await armario.documentosPorNivel(nivel);
  const inv = await inventarioConjunto(docs, nivel);
  const livro = identificarLivro(pergunta, inv.livros);
  const intencao = intencaoConteudo(pergunta);
  if (!livro) {
    // Sem livro nomeado: indice de texto no armario
    // inteiro entrega so os candidatos (buscarInteiro
    // ja faz isso), sem varrer livro por livro.
    const conhecido = (() => {
      const p = limpo(pergunta);
      return [
        ["pequeno principe", "O Pequeno Príncipe"],
        ["crime e castigo", "Crime e Castigo"],
        ["dom quixote", "Dom Quixote"],
        ["sonho de uma noite", "Sonho de Uma Noite de Verão"],
        ["orgulho e preconceito", "Orgulho e Preconceito"],
        ["dracula", "Drácula"], ["odisseia", "Odisseia"],
      ].find(([trecho]) => p.includes(trecho)) ||
        PERSONAGENS_CONHECIDOS
          .filter(([personagem]) => p.includes(personagem))
          .map(([, trecho]) => [trecho, nomeBonito(trecho)])[0];
    })();
    if (conhecido)
      return { livro: conhecido[1], origens: [], intencao,
        trechos: [], total_pedacos_livro: 0,
        casaRespondeu: inv.casaRespondeu };
    const achados = typeof armario.buscarInteiro === "function"
      ? (await armario.buscarInteiro(pergunta, nivel, limite)
          .catch(() => ({ achados: [] }))).achados || []
      : [];
    return { livro: null, origens: [], intencao,
      trechos: achados.slice(0, limite).map((a) => ({
        titulo: a.titulo,
        trecho: String(a.trecho || "").slice(0, 2000),
        ordem: a.ordem, nivel: a.nivel })),
      total_pedacos_livro: 0, casaRespondeu: inv.casaRespondeu };
  }
  const docLocal = docs.find((d) =>
    chaveTitulo(nomeBonito(d.titulo)) === livro.chave);
  if (!docLocal)
    return { livro: livro.nome, origens: livro.origens,
      intencao, trechos: [], total_pedacos_livro: 0,
      casaRespondeu: inv.casaRespondeu };
  const total = typeof armario.contarPedacosDocumento ===
      "function"
    ? await armario.contarPedacosDocumento(docLocal.id)
    : (docLocal.quantidade_pedacos || 0);
  const termos = [...new Set(palavrasConteudo(pergunta))]
    .filter((t) => !PARADAS_CONTEUDO.has(t))
    .filter((t) => !palavrasConteudo(livro.nome).includes(t));
  let escolhidos = [];
  if (total && intencao === "inicio") {
    escolhidos = pontuarCandidatos(
      await armario.pedacosDoDocumento(docLocal.id,
        { limite }), termos);
  } else if (total && intencao === "fim") {
    escolhidos = pontuarCandidatos(
      await armario.pedacosDoDocumento(docLocal.id,
        { limite, direcao: -1 }), termos)
      .sort((a, b) => a.ordem - b.ordem);
  } else if (total && intencao === "resumo") {
    const meio = Math.max(0, Math.floor(total / 2) - 1);
    const [comeco, meioPedacos, fim] = await Promise.all([
      armario.pedacosDoDocumento(docLocal.id, { limite: 2 }),
      armario.pedacosDoDocumento(docLocal.id,
        { limite: 2, pular: meio }),
      armario.pedacosDoDocumento(docLocal.id,
        { limite: 2, direcao: -1 }),
    ]);
    escolhidos = pontuarCandidatos(
      [...comeco, ...meioPedacos,
        ...fim.sort((a, b) => a.ordem - b.ordem)], termos);
  } else if (total) {
    // Tema/trecho: indice de texto dentro do livro.
    let candidatos = typeof armario.candidatosTexto ===
        "function" && termos.length
      ? await armario.candidatosTexto(termos, nivel,
          { documentoId: docLocal.id, limite: 200 })
      : null;
    if (!candidatos || !candidatos.length)
      candidatos = await armario.pedacosDoDocumento(docLocal.id);
    const pontuados = pontuarCandidatos(candidatos, termos);
    const uteis = pontuados.filter((c) =>
      !/(sinopse de|infolivros|projeto aldus|info livros)/i
        .test(c.texto.slice(0, 400)));
    const base = uteis.length > limite ? uteis : pontuados;
    escolhidos = base.filter((c) => c.pontos > 0)
      .sort((a, b) => b.distintos - a.distintos ||
        b.pontos - a.pontos || a.ordem - b.ordem)
      .slice(0, limite);
    if (!escolhidos.length)
      escolhidos = pontuarCandidatos(
        await armario.pedacosDoDocumento(docLocal.id,
          { limite }), termos);
    escolhidos.sort((a, b) => a.ordem - b.ordem);
  }
  const vistos = new Set();
  const trechos = escolhidos.filter((c) => {
    const chave = c.titulo + "|" + c.ordem;
    if (vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  }).slice(0, limite).map((c) => ({
    titulo: c.titulo,
    trecho: String(c.texto || "").slice(0, 2000),
    ordem: c.ordem, nivel: c.nivel,
  }));
  return { livro: livro.nome, origens: livro.origens,
    intencao, trechos, total_pedacos_livro: total,
    casaRespondeu: inv.casaRespondeu };
}
module.exports = { ...module.exports,
  responderPagina: responderPaginaDireto,
  buscarTrechosLivro: buscarTrechosDireto,
  paginasRecuperadasDireto };
