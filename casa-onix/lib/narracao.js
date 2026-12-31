// Narracao Edge TTS (pacote da Cristal/Turquesa trazido
// pelo pai, 2026-12-31), adaptado pro servidor da casa
// do Onix (http puro, sem express): so acrescenta.
// Ordem do pai: da voz Brasil masculina so uma, a
// melhor, natural e nao robotica: Antonio.
const VOZ_ANTONIO = "pt-BR-AntonioNeural";
const VOZES = {
  "pt-BR-AntonioNeural":
    { nome: "Antonio (Brasil)", genero: "masculina" },
  "pt-BR-FranciscaNeural":
    { nome: "Francisca (Brasil)", genero: "feminina" },
  "pt-BR-ThalitaMultilingualNeural":
    { nome: "Thalita (Brasil)", genero: "feminina" },
  "en-US-AndrewMultilingualNeural":
    { nome: "Andrew (multilingue)", genero: "masculina" },
  "en-US-AvaMultilingualNeural":
    { nome: "Ava (multilingue)", genero: "feminina" },
  "pt-PT-DuarteNeural":
    { nome: "Duarte (Portugal)", genero: "masculina" },
  "pt-PT-RaquelNeural":
    { nome: "Raquel (Portugal)", genero: "feminina" },
};
const MAX_CARACTERES = 1200;
const TETO_DIA = parseInt(
  process.env.NARRACAO_TETO_DIA || "3000", 10);

let ttsPromise = null;
function pegarTTS() {
  if (!ttsPromise) {
    ttsPromise = import("@andresaya/edge-tts")
      .then(({ EdgeTTS }) => new EdgeTTS({ timeout: 30000 }));
  }
  return ttsPromise;
}

let diaAtual = new Date().toISOString().slice(0, 10);
let usadosHoje = 0;
function dentroDoTeto() {
  const hoje = new Date().toISOString().slice(0, 10);
  if (hoje !== diaAtual) { diaAtual = hoje; usadosHoje = 0; }
  return usadosHoje < TETO_DIA;
}

const cache = new Map();
const CACHE_MAX = 60;
function cacheGuardar(chave, audio) {
  if (cache.size >= CACHE_MAX)
    cache.delete(cache.keys().next().value);
  cache.set(chave, audio);
}

function limparTexto(t) {
  return String(t || "")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_CARACTERES);
}

// Gera MP3 de verdade. ttsFalso so pra teste local.
async function gerarNarracao(texto, opcoes = {}) {
  const limpo = limparTexto(texto);
  if (!limpo) return null;
  const voz = VOZES[opcoes.voz] ? opcoes.voz : VOZ_ANTONIO;
  let velocidade = Number(opcoes.velocidade) || 0;
  velocidade = Math.max(-50, Math.min(100, velocidade));
  if (!dentroDoTeto()) return null;
  const chave = voz + "|" + velocidade + "|" + limpo;
  if (cache.has(chave)) return cache.get(chave);
  const tts = opcoes.tts || await pegarTTS();
  const r = await tts.generate(limpo, voz,
    { rate: velocidade + "%" });
  const audio = Buffer.from(r.audio);
  if (!audio.length) throw new Error("audio vazio");
  usadosHoje++;
  cacheGuardar(chave, audio);
  return audio;
}

module.exports = { gerarNarracao, limparTexto, VOZES,
  VOZ_ANTONIO, MAX_CARACTERES };
