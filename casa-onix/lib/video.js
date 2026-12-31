// Video 2026-12-30 (pedido do pai): compressor de video em
// arquivo proprio separado, sem misturar no lib/arquivo.js.
// Comprime de verdade com ffmpeg (binario do ffmpeg-static,
// baixado na instalacao do Render; sem ele, usa o ffmpeg do
// sistema se existir). Um trabalho pesado por vez ja e
// garantido pela fila do upload em lib/arquivo.js.
// Limites honestos: entrada ate 200 MB, duracao ate 5 min,
// saida ate 10 MB (cabe no documento do Mongo com folga).
// Passou disso, falha avisando simples, sem corte escondido:
// o video nunca e cortado, so fica menor e assistivel.
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");

const VIDEO_EXT = [".mp4", ".webm", ".mov", ".m4v"];
const TETO_ENTRADA_BYTES = 200 * 1024 * 1024;
const TETO_SAIDA_BYTES = 10 * 1024 * 1024;
const TETO_DURACAO_SEGUNDOS = 5 * 60;
const TEMPO_MAXIMO_MS = 8 * 60 * 1000;

function caminhoFfmpeg() {
  try {
    const estatico = require("ffmpeg-static");
    if (estatico && fs.existsSync(estatico)) return estatico;
  } catch {}
  return "ffmpeg";
}

function rodarFfmpeg(argumentos) {
  return new Promise((resolve, reject) => {
    const processo = spawn(caminhoFfmpeg(), argumentos, {
      stdio: ["ignore", "ignore", "pipe"],
    });
    let erroTexto = "";
    const relogio = setTimeout(() => {
      processo.kill("SIGKILL");
      reject(new Error("video demorou demais pra comprimir " +
        "(teto de 8 minutos); manda um video mais curto"));
    }, TEMPO_MAXIMO_MS);
    processo.stderr.on("data", (p) => {
      erroTexto = (erroTexto + p.toString()).slice(-4000);
    });
    processo.on("error", (erro) => {
      clearTimeout(relogio);
      reject(new Error("compressor de video nao ligou aqui: " +
        erro.message));
    });
    processo.on("close", (codigo) => {
      clearTimeout(relogio);
      resolve({ codigo, erroTexto });
    });
  });
}

async function duracaoSegundos(caminho) {
  const { erroTexto } = await rodarFfmpeg(["-i", caminho]);
  const achou = erroTexto.match(
    /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!achou) return null;
  return Number(achou[1]) * 3600 + Number(achou[2]) * 60 +
    Number(achou[3]);
}

async function comprimirUmaVez(entrada, largura, qualidade) {
  const saida = path.join(os.tmpdir(),
    "onix-video-" + crypto.randomUUID() + ".mp4");
  const { codigo, erroTexto } = await rodarFfmpeg([
    "-y", "-i", entrada,
    // Limita largura E altura: video em pe tambem encolhe.
    "-vf", "scale=w='min(" + largura + ",iw)':h='min(" + largura +
      ",ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
    "-r", "24", "-threads", "1",
    "-c:v", "libx264", "-preset", "veryfast",
    "-crf", String(qualidade), "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "64k", "-ac", "1",
    "-movflags", "+faststart", saida,
  ]);
  if (codigo !== 0 || !fs.existsSync(saida)) {
    fs.rmSync(saida, { force: true });
    throw new Error("nao consegui comprimir esse video " +
      "(formato pode nao ser aceito); nada foi guardado. " +
      "Detalhe: " + erroTexto.split("\n").filter(Boolean)
        .slice(-1)[0]);
  }
  return saida;
}

// Comprime e devolve { caminho, tamanho_depois, duracao }.
// Quem chama apaga o arquivo temporario depois de guardar.
async function comprimirVideo(caminho, tamanhoAntes) {
  if (tamanhoAntes > TETO_ENTRADA_BYTES)
    throw new Error("video grande demais pra casa gratis " +
      "(teto de entrada de 200 MB); manda um mais curto, " +
      "sem corte escondido");
  const duracao = await duracaoSegundos(caminho);
  if (duracao === null)
    throw new Error("nao reconheci esse arquivo como video " +
      "de verdade; nada foi guardado");
  if (duracao > TETO_DURACAO_SEGUNDOS)
    throw new Error("video longo demais pra casa gratis " +
      "(teto de 5 minutos, esse tem " + Math.round(duracao) +
      " segundos); manda um mais curto, sem corte escondido");
  let saida = await comprimirUmaVez(caminho, 640, 28);
  let tamanhoDepois = fs.statSync(saida).size;
  if (tamanhoDepois > TETO_SAIDA_BYTES) {
    // Segunda passada mais forte, ainda assistivel, antes
    // de desistir: 480 de largura, qualidade menor.
    fs.rmSync(saida, { force: true });
    saida = await comprimirUmaVez(caminho, 480, 32);
    tamanhoDepois = fs.statSync(saida).size;
  }
  if (tamanhoDepois > TETO_SAIDA_BYTES) {
    fs.rmSync(saida, { force: true });
    throw new Error("video comprimido ainda ficou grande " +
      "demais pro armario gratis (teto de 10 MB guardado, " +
      "Mongo total de 512 MB); manda um mais curto, " +
      "sem corte escondido");
  }
  return { caminho: saida, tamanho_depois: tamanhoDepois,
    duracao_segundos: Math.round(duracao) };
}

module.exports = {
  VIDEO_EXT, TETO_ENTRADA_BYTES, TETO_SAIDA_BYTES,
  TETO_DURACAO_SEGUNDOS, comprimirVideo, duracaoSegundos,
  // Assistir video (2026-12-31) reusa o mesmo ffmpeg.
  rodarFfmpeg, caminhoFfmpeg,
};
