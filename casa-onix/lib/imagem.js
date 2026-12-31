// Imagem do Diamante Black (pacote da Esmeralda,
// 2026-12-31, "pode" do pai): gerar imagem de verdade
// quando pedirem do jeito dele, entregar no WhatsApp
// sem link, nunca fingir criacao. Caminho gratis de
// verdade, sem cartao: primeiro as duas Gemini que ja
// estao no Render (modelo de imagem, chave 1 e depois
// a 2 se der limite), reserva gratis sem chave
// (Pollinations). Se nenhum gerar, devolve null e quem
// chamou avisa honesto -- texto nunca diz "criei" sem
// imagem na mao. Valor de chave nunca em erro/log.

function limpo(texto) {
  return String(texto || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

// Pedido de GERAR, do jeito do pai, sem frase decorada:
// "gera uma imagem de um diamante preto", "desenha um
// carneiro", "faz um retrato de...", "manda uma imagem
// de praia". Nao rouba o que ja funciona: foto dele/cara
// (cara-diamante), foto do pai guardada, capa/pagina de
// livro, guardar foto, pedido de audio/voz.
function ehPedidoGerarImagem(pergunta) {
  const p = limpo(pergunta)
    .replace(/^\[citando: "[^"]*"\]\s*/, "");
  if (!p) return false;
  if (/\b(audio|voz|pagina|capa|guarda|guardar|salva|salvar)\b/
      .test(p)) return false;
  if (/(foto|imagem|cara) (sua|dele|do diamante|do pai|de voce|de vc)\b/
      .test(p)) return false;
  if (/\b(sua|teu|seu) (foto|imagem|cara)\b/.test(p))
    return false;
  if (/\b(cade|mostra) (teu|seu) pai\b/.test(p)) return false;
  // Desenhar sozinho ja e gerar: "desenha um carneiro",
  // "desenha-me um carneiro" (o do Pequeno Principe).
  if (/\bdesenha(-me)?\b/.test(p) &&
      !/\bdesenha (a|o) (pagina|capa)\b/.test(p)) return true;
  const verbo = /\b(gera|gerar|cria|criar|faz|fazer|monta|montar|produz|produzir|desenhar)\b/;
  const coisa = /\b(imagem|foto|desenho|retrato|arte|ilustracao|quadro)\b/;
  if (verbo.test(p) && coisa.test(p)) return true;
  // "manda uma imagem de...", "quero um desenho de..."
  if (/\b(manda|envia|quero|traz)\b[^.]{0,25}\b(uma? )?(imagem|desenho|retrato|arte|ilustracao)\b/
      .test(p)) return true;
  return false;
}

// Descricao pro motor: as palavras do pai, sem o nome
// dele nem o verbo de pedir. Curta, sem segredo (a
// trava de segredo do chat roda antes de chegar aqui).
function descricaoDoPedido(pergunta) {
  const bruto = String(pergunta || "")
    .replace(/^\[citando: "[^"]*"\]\s*/, "")
    .replace(/\bdiamante black\b/gi, "")
    .replace(/\s+/g, " ").trim().slice(0, 500);
  return bruto;
}

function chavesGemini() {
  const vistas = new Set();
  const saida = [];
  for (const nome of ["GEMINI_API_KEY_1", "GEMINI_API_KEY_2",
      "GEMINI_API_KEY"]) {
    const valor = String(process.env[nome] || "")
      .trim().replace(/^["']|["']$/g, "");
    if (valor && !vistas.has(valor)) {
      vistas.add(valor);
      saida.push(valor);
    }
  }
  return saida;
}

const TETO_IMAGEM_BYTES = 8 * 1024 * 1024;
function imagemValida(dados, mimetype) {
  if (!dados || !dados.length ||
      dados.length > TETO_IMAGEM_BYTES) return false;
  const mime = String(mimetype || "").split(";")[0].trim();
  if (!/^image\/(png|jpe?g|webp|gif)$/.test(mime))
    return false;
  // Assinatura de verdade, nao pagina de erro disfarcada.
  const b = dados;
  if (mime === "image/png")
    return b[0] === 0x89 && b[1] === 0x50;
  if (mime === "image/jpeg")
    return b[0] === 0xff && b[1] === 0xd8;
  if (mime === "image/webp")
    return b.slice(0, 4).toString() === "RIFF";
  if (mime === "image/gif")
    return b.slice(0, 3).toString() === "GIF";
  return false;
}

async function comTeto(promessa, tetoMs, controle) {
  const relogio = setTimeout(() => controle.abort(), tetoMs);
  try { return await promessa; }
  finally { clearTimeout(relogio); }
}

// Gemini de imagem com as chaves que ja estao no
// Render: uma por vez, limite (429) passa pra segunda.
async function gerarComGemini(descricao, buscar) {
  const modelo = process.env.GEMINI_MODELO_IMAGEM ||
    "gemini-2.5-flash-image";
  const teto = Number(process.env.GEMINI_IMAGEM_TETO_MS) ||
    90000;
  for (const chave of chavesGemini()) {
    const controle = new AbortController();
    try {
      const r = await comTeto(buscar(
        "https://generativelanguage.googleapis.com" +
        "/v1beta/models/" + modelo + ":generateContent",
        { method: "POST", signal: controle.signal,
          headers: { "content-type": "application/json",
            "x-goog-api-key": chave },
          body: JSON.stringify({
            contents: [{ parts: [{ text:
              "Gere uma imagem a partir deste pedido, " +
              "sem texto escrito dentro da imagem: " +
              descricao }] }],
            generationConfig: {
              responseModalities: ["TEXT", "IMAGE"] },
          }) }), teto, controle);
      if (!r.ok) continue; // limite/erro: tenta a outra
      const dados = await r.json().catch(() => ({}));
      const partes = (((dados.candidates || [])[0] || {})
        .content || {}).parts || [];
      for (const parte of partes) {
        const inline = parte.inlineData || parte.inline_data;
        if (!inline || !inline.data) continue;
        const buffer = Buffer.from(inline.data, "base64");
        const mime = inline.mimeType || inline.mime_type ||
          "image/png";
        if (imagemValida(buffer, mime))
          return { dados: buffer, mimetype: mime,
            origem: "gemini" };
      }
    } catch { /* tenta a proxima chave/reserva */ }
  }
  return null;
}

// Reserva gratis sem chave e sem cadastro. So a
// descricao do pedido vai na URL; nada de segredo.
async function gerarComReserva(descricao, buscar) {
  const teto = Number(process.env.RESERVA_IMAGEM_TETO_MS) ||
    60000;
  const controle = new AbortController();
  try {
    const url = "https://image.pollinations.ai/prompt/" +
      encodeURIComponent(descricao.slice(0, 300)) +
      "?width=1024&height=1024&nologo=true";
    const r = await comTeto(
      buscar(url, { signal: controle.signal }),
      teto, controle);
    if (!r.ok) return null;
    const mime = (r.headers && r.headers.get &&
      r.headers.get("content-type")) || "image/jpeg";
    const buffer = Buffer.from(await r.arrayBuffer());
    if (imagemValida(buffer, mime))
      return { dados: buffer,
        mimetype: String(mime).split(";")[0].trim(),
        origem: "reserva-gratis" };
  } catch { /* sem imagem: honesto */ }
  return null;
}

// Gera de verdade ou devolve null. buscar injetavel
// pra teste local, nunca chama rede no teste.
async function gerarImagem(descricao, opcoes = {}) {
  const texto = String(descricao || "").trim().slice(0, 500);
  if (!texto) return null;
  const buscar = opcoes.buscar || fetch;
  return (await gerarComGemini(texto, buscar)) ||
    (await gerarComReserva(texto, buscar));
}

module.exports = { ehPedidoGerarImagem, descricaoDoPedido,
  gerarImagem, imagemValida, TETO_IMAGEM_BYTES };
