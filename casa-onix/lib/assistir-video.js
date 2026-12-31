// Assistir video (pacote da Esmeralda, 2026-12-31,
// "pode" do pai): video puro marcado ou link, ele
// assiste de verdade e responde no contexto.
// Tetos provados no Diamante Bot:
// - ate 8 MB vai inteiro pra visao;
// - 8 a 60 MB corta trecho de ate 1min30 comecando
//   ~10% pra dentro (video gigante: 60s), comprime
//   480p rapido (ffmpeg veryfast, crf 28, AAC 64k)
//   pra caber abaixo de 8 MB;
// - acima de 60 MB ou se falhar: capa + legenda +
//   duracao, avisando que so viu a capa, sem fingir;
// - link TikTok/Instagram/Facebook/X baixa em
//   pedacos pra disco temporario, NUNCA inteiro na
//   memoria; YouTube nao baixa aqui, vai direto pra
//   Gemini assistir pelo caminho dela;
// - temporario apaga na hora que termina (teto do
//   pacote: ate 2 min).
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { rodarFfmpeg, duracaoSegundos } = require("./video");

const TETO_VISAO_BYTES = 8 * 1024 * 1024;
const TETO_ENTRADA_BYTES = 60 * 1024 * 1024;

function caminhoTemp(ext) {
  return path.join(os.tmpdir(),
    "onix-assistir-" + crypto.randomUUID() + ext);
}
function apagar(caminho) {
  if (caminho) fs.rmSync(caminho, { force: true });
}

// Link de video do jeito que o pai manda, sem frase
// decorada. So as origens do pacote; link qualquer
// continua conversa normal.
function detectarLinkVideo(texto) {
  const achou = String(texto || "")
    .match(/https?:\/\/[^\s<>"']+/i);
  if (!achou) return null;
  const url = achou[0].replace(/[),.;]+$/, "");
  let host = "";
  try { host = new URL(url).hostname.toLowerCase(); }
  catch { return null; }
  const origens = [
    ["youtube", /(^|\.)(youtube\.com|youtu\.be)$/],
    ["tiktok", /(^|\.)tiktok\.com$/],
    ["instagram", /(^|\.)instagram\.com$/],
    ["facebook", /(^|\.)(facebook\.com|fb\.watch)$/],
    ["x", /(^|\.)(x\.com|twitter\.com)$/],
  ];
  for (const [origem, regra] of origens)
    if (regra.test(host)) return { url, origem };
  return null;
}

// Baixa em pedacos pra disco, conferindo o teto
// enquanto baixa: passou de 60 MB, para e apaga.
// Pagina HTML (rede social fechada) nao e video:
// tenta a capa de video declarada na pagina
// (og:video) uma vez; nao achou, erro honesto.
async function baixarParaDisco(url, opcoes = {}) {
  const buscar = opcoes.buscar || fetch;
  const teto = opcoes.tetoBytes || TETO_ENTRADA_BYTES;
  const tetoMs = opcoes.tetoMs || 60000;
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), tetoMs);
  const destino = caminhoTemp(".mp4");
  try {
    const r = await buscar(url, {
      signal: controle.signal, redirect: "follow",
      headers: { "user-agent":
        "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36" },
    });
    if (!r.ok || !r.body) return { erro: "nao-baixou" };
    const tipo = String(
      (r.headers && r.headers.get &&
        r.headers.get("content-type")) || "")
      .split(";")[0].trim().toLowerCase();
    if (tipo.startsWith("text/html")) {
      // Le so o comeco da pagina, em pedacos, atras
      // do endereco direto do video (og:video).
      let pagina = "";
      const leitor = r.body.getReader();
      while (pagina.length < 512 * 1024) {
        const { done, value } = await leitor.read();
        if (done) break;
        pagina += Buffer.from(value).toString("utf8");
        if (/og:video/.test(pagina) &&
            pagina.length > 65536) break;
      }
      try { await leitor.cancel(); } catch {}
      const direto = pagina.match(
        /property=["']og:video(?::url)?["'][^>]*content=["']([^"']+)["']/i) ||
        pagina.match(
        /content=["']([^"']+)["'][^>]*property=["']og:video(?::url)?["']/i);
      if (!direto || opcoes.jaTentouPagina)
        return { erro: "nao-baixou" };
      return baixarParaDisco(
        direto[1].replace(/&amp;/g, "&"),
        { ...opcoes, jaTentouPagina: true });
    }
    if (tipo && !tipo.startsWith("video/") &&
        tipo !== "application/octet-stream")
      return { erro: "nao-baixou" };
    const saida = fs.createWriteStream(destino);
    let tamanho = 0;
    try {
      for await (const pedaco of r.body) {
        tamanho += pedaco.length;
        if (tamanho > teto) {
          saida.destroy();
          apagar(destino);
          return { erro: "grande" };
        }
        if (!saida.write(pedaco))
          await new Promise((ok) => saida.once("drain", ok));
      }
      await new Promise((ok, falha) => {
        saida.end(ok);
        saida.once("error", falha);
      });
    } catch (erro) {
      saida.destroy();
      apagar(destino);
      throw erro;
    }
    if (!tamanho) { apagar(destino); return { erro: "nao-baixou" }; }
    return { caminho: destino, tamanho };
  } catch {
    apagar(destino);
    return { erro: "nao-baixou" };
  } finally {
    clearTimeout(relogio);
  }
}

// Prepara o arquivo pra visao sem passar de 8 MB.
// Devolve { caminho, parcial, duracao, apagarDepois }
// ou { erro }. Original <= 8 MB vai inteiro, como ta.
async function prepararParaVisao(caminho, tamanho) {
  const duracao = await duracaoSegundos(caminho)
    .catch(() => null);
  if (tamanho <= TETO_VISAO_BYTES)
    return { caminho, parcial: false, duracao,
      apagarDepois: false };
  if (tamanho > TETO_ENTRADA_BYTES)
    return { erro: "grande", duracao };
  if (!duracao) return { erro: "formato", duracao };
  const comeco = Math.floor(duracao * 0.10);
  const trecho = duracao > 600 ? 60
    : Math.min(90, Math.max(5, duracao - comeco));
  for (const crf of [28, 34]) {
    const saida = caminhoTemp(".mp4");
    const { codigo } = await rodarFfmpeg([
      "-y", "-ss", String(comeco), "-i", caminho,
      "-t", String(trecho),
      "-vf", "scale=w='min(480,iw)':h='min(480,ih)':" +
        "force_original_aspect_ratio=decrease:" +
        "force_divisible_by=2",
      "-threads", "1", "-c:v", "libx264",
      "-preset", "veryfast", "-crf", String(crf),
      "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "64k",
      "-ac", "1", "-movflags", "+faststart", saida,
    ]);
    if (codigo === 0 && fs.existsSync(saida) &&
        fs.statSync(saida).size <= TETO_VISAO_BYTES &&
        fs.statSync(saida).size > 0)
      return { caminho: saida, parcial: true, duracao,
        apagarDepois: true };
    apagar(saida);
  }
  return { erro: "nao-coube", duracao };
}

// Capa de verdade: um quadro do video, pra quando
// nao da pra assistir inteiro (acima de 60 MB nao
// baixa; ai a capa vem da miniatura do WhatsApp).
async function extrairCapa(caminho, duracao) {
  const saida = caminhoTemp(".jpg");
  const instante = duracao
    ? Math.min(Math.max(duracao / 2, 0.5), duracao - 0.1)
    : 1;
  const { codigo } = await rodarFfmpeg([
    "-y", "-ss", String(instante), "-i", caminho,
    "-frames:v", "1",
    "-vf", "scale=w='min(480,iw)':h='min(480,ih)':" +
      "force_original_aspect_ratio=decrease",
    "-q:v", "4", saida,
  ]);
  if (codigo !== 0 || !fs.existsSync(saida) ||
      !fs.statSync(saida).size) {
    apagar(saida);
    return null;
  }
  const dados = fs.readFileSync(saida);
  apagar(saida);
  return dados;
}

// Le o preparado (<= 8 MB) em pedacos do disco.
// O original grande nunca entra inteiro na memoria.
async function lerPreparado(caminho) {
  const pedacos = [];
  let tamanho = 0;
  for await (const pedaco of fs.createReadStream(caminho)) {
    tamanho += pedaco.length;
    if (tamanho > TETO_VISAO_BYTES) return null;
    pedacos.push(pedaco);
  }
  return Buffer.concat(pedacos);
}

module.exports = { detectarLinkVideo, baixarParaDisco,
  prepararParaVisao, extrairCapa, lerPreparado,
  caminhoTemp, apagar,
  TETO_VISAO_BYTES, TETO_ENTRADA_BYTES };
