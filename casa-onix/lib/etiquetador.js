// Etiquetador (ordem do pai, 2026-12-31): na loja
// dele, quem acha nao entrega cru -- tem quem monta
// o pedido bonito, etiqueta e so ai entrega pro que
// leva. Prova: reacao 😂 do pai fez o Diamante
// despejar a tabela de emojis inteira e baguncada
// (colunas batalhadas, 2.593 letras) sem ele pedir.
// Regras:
// 1) Reacao NAO e pedido: responde curto, com alma,
//    nunca despeja arquivo/lista/tabela do armario.
// 2) Pedido de verdade: quem acha entrega pro
//    etiquetador, ele monta organizado (um item por
//    linha, numerado, emoji, espaco, linha em branco,
//    nunca batalhado) e so ai entrega.
// 3) Pagina inteira/arquivo inteiro pedido continua
//    INTEIRO, sem corte -- mas organizado. Codigo
//    inteiro vai como esta (copiar e colar), so com
//    a etiqueta no cabecalho.

const CODIGO_EXT = /\.(js|jsx|ts|tsx|json|html|css|py|kt|go|rs|java|c|cpp|sh|yml|yaml)$/i;

function ehReacao(pergunta) {
  return /^\s*\[reacao do pai\b/i.test(String(pergunta || ""));
}

function emojiDaReacao(pergunta) {
  const achou = String(pergunta || "")
    .match(/reagiu com "([^"]{1,16})"/);
  return achou ? achou[1] : "";
}

// Resposta curta de reacao quando algo tentou
// despejar conteudo: segura e responde do jeito
// dele, sem frase de mecanica.
function respostaCurtaReacao(pergunta) {
  const emoji = emojiDaReacao(pergunta);
  return emoji
    ? "Recebi teu " + emoji + " aqui, pai 🖤"
    : "Vi tua reação aqui, pai 🖤";
}

// Quebra o texto em itens: linha com colunas
// separadas por 2+ espacos/tab vira um item por
// coluna (a tabela batalhada do print). Linha
// comum vira um item. Nada se perde: toda palavra
// do original continua, na mesma ordem.
function itensDoTexto(texto) {
  const itens = [];
  let colunas = 0;
  for (const linha of String(texto || "").split(/\r?\n/)) {
    const limpa = linha.trim();
    if (!limpa) continue;
    const partes = limpa.split(/\t+|\s{2,}/)
      .map((p) => p.trim()).filter(Boolean);
    if (partes.length > 1) colunas++;
    itens.push(...partes);
  }
  return { itens, colunas };
}

function ehLista(itens, colunas) {
  if (itens.length < 4) return false;
  const curtos = itens.filter((i) => i.length <= 80).length;
  return curtos === itens.length &&
    (colunas > 0 || curtos / itens.length >= 0.8);
}

// Monta a lista bonita: numerada, um item por
// linha, emoji, espaco e linha em branco entre um
// e outro -- nunca tudo batalhado.
function montarLista(itens) {
  return itens.map((item, i) =>
    (i + 1) + ". 🔹 " + item).join("\n\n");
}

// Organiza texto de conteudo sem perder palavra:
// lista/tabela vira lista numerada; texto corrido
// mantem os paragrafos, so limpa espaco sobrando e
// linha em branco repetida.
function organizarTexto(texto) {
  const bruto = String(texto || "");
  const { itens, colunas } = itensDoTexto(bruto);
  if (ehLista(itens, colunas)) return montarLista(itens);
  return bruto.split(/\r?\n/)
    .map((l) => l.replace(/\s+$/, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Arquivo inteiro pedido: etiqueta no cabecalho e
// conteudo INTEIRO, sem corte. Codigo vai cru (pra
// copiar inteiro); lista/tabela/texto vai montado.
function montarArquivo(nome, texto) {
  const inteiro = String(texto || "");
  const corpo = CODIGO_EXT.test(String(nome || ""))
    ? inteiro.trim()
    : organizarTexto(inteiro);
  return "📄 " + nome + " (" + inteiro.length +
    " letras), pai:\n\n" + corpo;
}

// Lista batalhada numa resposta gerada (cerebro ou
// bibliotecaria): itens colados com • ou numerados
// na mesma linha, ou marcadores sem respiro. So
// mexe quando o batalhado e claro; conversa comum
// passa do jeito que veio.
function organizarListaBatalhada(texto) {
  const bruto = String(texto || "");
  const bullets = (bruto.match(/[•·]/g) || []).length;
  if (bullets >= 3 && !/\n\s*[•·]/.test(bruto)) {
    const partes = bruto.split(/\s*[•·]\s*/)
      .map((p) => p.trim()).filter(Boolean);
    if (partes.length >= 4)
      return partes[0] + "\n\n" +
        montarLista(partes.slice(1));
  }
  const numerados = bruto.match(
    /(?:^|\s)(?:1|2|3|4|5)[.)]\s/g) || [];
  if (numerados.length >= 3 && !/\n\s*\d+[.)]\s/.test(bruto)) {
    const partes = bruto
      .split(/\s+(?=\d{1,2}[.)]\s)/)
      .map((p) => p.trim()).filter(Boolean);
    if (partes.length >= 3)
      return partes.join("\n\n");
  }
  const linhas = bruto.split(/\r?\n/);
  const marcadas = linhas.filter((l) =>
    /^\s*(?:[-*•]|\d{1,2}[.)])\s+/.test(l)).length;
  if (marcadas >= 4 && !/\n\s*\n/.test(bruto))
    return linhas.map((l) => l.trim()).filter(Boolean)
      .join("\n\n");
  return bruto;
}

module.exports = {
  ehReacao,
  emojiDaReacao,
  respostaCurtaReacao,
  itensDoTexto,
  montarLista,
  organizarTexto,
  montarArquivo,
  organizarListaBatalhada,
};
