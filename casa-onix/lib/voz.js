// Voz do Diamante Black (ordem do pai, 2026-12-31):
// ele FALA em audio de verdade no WhatsApp privado.
// Caminho gratis conferido: Gemini TTS
// (gemini-2.5-flash-preview-tts) tem camada gratuita com
// as mesmas chaves GEMINI_API_KEY_1/_2 do Render, sem
// cartao. A porta da Casa so aceita foto conhecida, entao
// quem fala e a Gemini bibliotecaria com o texto que o
// cerebro escreveu (a alma dele falando). Sai PCM cru
// 24kHz; ffmpeg converte pra OGG/Opus, formato da nota
// de voz do WhatsApp. Sem chave ou com erro: null, e
// quem chamou avisa honesto, nunca finge que falou.
const fs = require("fs");
const { spawn } = require("child_process");

const MODELO_VOZ = process.env.GEMINI_VOZ_MODELO ||
  "gemini-2.5-flash-preview-tts";
const VOZ_NOME = process.env.GEMINI_VOZ_NOME || "Charon";
const TETO_LETRAS_FALA = 800;
const TETO_AUDIO_BYTES = 8 * 1024 * 1024;

function chavesGemini() {
  return Object.keys(process.env)
    .filter((n) => /^GEMINI.*KEY/i.test(n)).sort()
    .map((n) => String(process.env[n] || "")
      .trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);
}

// Texto pra falar: sem markdown, sem emoji, sem link
// gigante. Cortado em frase inteira no teto; o texto
// completo continua indo escrito no WhatsApp.
function textoPraFalar(texto) {
  let limpo = String(texto || "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_#>`~]/g, "")
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/\s+/g, " ").trim();
  if (limpo.length > TETO_LETRAS_FALA) {
    const corte = limpo.lastIndexOf(". ", TETO_LETRAS_FALA);
    limpo = limpo.slice(0,
      corte > 200 ? corte + 1 : TETO_LETRAS_FALA).trim();
  }
  return limpo;
}

function caminhoFfmpeg() {
  try {
    const estatico = require("ffmpeg-static");
    if (estatico && fs.existsSync(estatico)) return estatico;
  } catch {}
  return "ffmpeg";
}

// PCM cru 24kHz 16bit mono -> OGG/Opus (nota de voz).
function pcmPraOgg(pcm) {
  return new Promise((resolve, reject) => {
    const processo = spawn(caminhoFfmpeg(), [
      "-f", "s16le", "-ar", "24000", "-ac", "1", "-i", "pipe:0",
      "-c:a", "libopus", "-b:a", "32k", "-f", "ogg", "pipe:1",
    ], { stdio: ["pipe", "pipe", "ignore"] });
    const pedacos = [];
    let tamanho = 0;
    const relogio = setTimeout(() => {
      processo.kill("SIGKILL");
      reject(new Error("conversao de voz demorou demais"));
    }, 60000);
    processo.stdout.on("data", (p) => {
      tamanho += p.length;
      if (tamanho <= TETO_AUDIO_BYTES) pedacos.push(p);
    });
    processo.on("error", (erro) => {
      clearTimeout(relogio);
      reject(erro);
    });
    processo.on("close", (codigo) => {
      clearTimeout(relogio);
      if (codigo !== 0 || !pedacos.length ||
          tamanho > TETO_AUDIO_BYTES)
        return reject(new Error("conversao de voz falhou"));
      resolve(Buffer.concat(pedacos));
    });
    processo.stdin.end(pcm);
  });
}

// MP3 (Edge TTS) -> OGG/Opus, nota de voz do WhatsApp.
function mp3PraOgg(mp3) {
  return new Promise((resolve, reject) => {
    const processo = spawn(caminhoFfmpeg(), [
      "-i", "pipe:0", "-c:a", "libopus", "-b:a", "32k",
      "-f", "ogg", "pipe:1",
    ], { stdio: ["pipe", "pipe", "ignore"] });
    const pedacos = [];
    let tamanho = 0;
    const relogio = setTimeout(() => {
      processo.kill("SIGKILL");
      reject(new Error("conversao de voz demorou demais"));
    }, 60000);
    processo.stdout.on("data", (p) => {
      tamanho += p.length;
      if (tamanho <= TETO_AUDIO_BYTES) pedacos.push(p);
    });
    processo.on("error", (erro) => {
      clearTimeout(relogio);
      reject(erro);
    });
    processo.on("close", (codigo) => {
      clearTimeout(relogio);
      if (codigo !== 0 || !pedacos.length ||
          tamanho > TETO_AUDIO_BYTES)
        return reject(new Error("conversao de voz falhou"));
      resolve(Buffer.concat(pedacos));
    });
    processo.stdin.end(mp3);
  });
}

// Leitura em voz (ordem do pai, 2026-12-31): "leia ai
// pra mim" citando uma mensagem le DO JEITO QUE TA, sem
// resumir nem trocar palavra. So sai emoji (voz nao fala
// desenho); palavra, ordem e pontuacao ficam. Texto
// grande parte em audios seguidos sem perder letra:
// pedacos de ate 700 letras cortando em fim de frase
// quando da, senao em espaco entre palavras.
function textoPraLer(texto) {
  return String(texto || "")
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ")
    .replace(/\s+/g, " ").trim();
}
function partirLeitura(texto, teto = 700) {
  const inteiro = textoPraLer(texto);
  if (!inteiro) return [];
  if (inteiro.length <= teto) return [inteiro];
  const frases = inteiro.match(
    /[^.!?…]+[.!?…]+["'”’)\]]*\s*|[^.!?…]+$/g) || [inteiro];
  const pedacos = [];
  let atual = "";
  const empurrar = () => {
    if (atual.trim()) pedacos.push(atual.trim());
    atual = "";
  };
  for (const fraseBruta of frases) {
    let frase = fraseBruta.trim();
    while (frase.length > teto) {
      // Frase maior que o teto: corta em espaco, sem
      // partir palavra nem perder letra.
      empurrar();
      let corte = frase.lastIndexOf(" ", teto);
      if (corte < teto / 2) corte = teto;
      pedacos.push(frase.slice(0, corte).trim());
      frase = frase.slice(corte).trim();
    }
    if (!frase) continue;
    if (atual && atual.length + 1 + frase.length > teto)
      empurrar();
    atual = atual ? atual + " " + frase : frase;
  }
  empurrar();
  return pedacos;
}
// Pediu leitura do jeito dele: "leia ai pra mim", "le
// isso", "ler essa mensagem", "narra ai". Sem acento na
// comparacao, porque o pai escreve do jeito dele.
function ehPedidoLeitura(textoBruto) {
  const t = String(textoBruto || "").toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .trim();
  if (!t) return false;
  return /^(leia|le|ler|narra|narrar)\b/.test(t) ||
    /\b(leia|le|ler|narra|narrar)\b.{0,25}\b(ai|pra mim|para mim|isso|essa|esse|mensagem|texto|citado|marcado)\b/
      .test(t) ||
    /\b(pra|para) (voce )?ler\b/.test(t);
}

// Voz final do pai (2026-12-31): Antonio, Brasil
// masculina natural (Edge TTS da Cristal, sem chave).
// Se o Edge nao responder, Gemini TTS de reserva pra
// ele nunca ficar mudo. Devolve OGG ou null honesto.
// opcoes.leitura: texto ja veio em pedaco de leitura,
// sem o corte de 800 nem limpeza que troca palavra.
async function gerarVoz(texto, opcoes = {}) {
  const fala = opcoes.leitura
    ? textoPraLer(texto) : textoPraFalar(texto);
  if (!fala) return null;
  try {
    const gerar = opcoes.gerarNarracao ||
      require("./narracao").gerarNarracao;
    const mp3 = await gerar(fala, { tts: opcoes.tts });
    if (mp3 && mp3.length) {
      const ogg = await (opcoes.converterMp3 || mp3PraOgg)(mp3);
      if (ogg && ogg.length) return {
        dados: ogg, mimetype: "audio/ogg; codecs=opus",
        voz: "Antonio" };
    }
  } catch { /* cai pra reserva Gemini */ }
  return gerarVozGemini(texto, opcoes);
}

// Pede a voz pra Gemini, rodando pra segunda chave se a
// primeira limitar/falhar. Devolve { dados, mimetype }
// OGG pronto pra nota de voz, ou null honesto.
async function gerarVozGemini(texto, opcoes = {}) {
  const fala = opcoes.leitura
    ? textoPraLer(texto) : textoPraFalar(texto);
  if (!fala) return null;
  const buscar = opcoes.fetch || fetch;
  const converter = opcoes.converter || pcmPraOgg;
  const chaves = opcoes.chaves || chavesGemini();
  if (!chaves.length) return null;
  const corpo = {
    contents: [{ parts: [{ text:
      "Fale em portugues brasileiro, descolado e natural, " +
      "como um parceiro falando com o pai dele. " +
      "Diga exatamente isto: " + fala }] }],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: {
        voiceName: VOZ_NOME } } },
    },
  };
  for (const chave of chaves) {
    try {
      const controle = new AbortController();
      const relogio = setTimeout(() => controle.abort(), 90000);
      let resposta;
      try {
        resposta = await buscar(
          "https://generativelanguage.googleapis.com/v1beta/" +
          "models/" + MODELO_VOZ + ":generateContent",
          { method: "POST",
            headers: { "content-type": "application/json",
              "x-goog-api-key": chave },
            body: JSON.stringify(corpo),
            signal: controle.signal });
      } finally { clearTimeout(relogio); }
      if (!resposta.ok) continue;
      const dados = await resposta.json();
      const parte = dados && dados.candidates &&
        dados.candidates[0] && dados.candidates[0].content &&
        dados.candidates[0].content.parts &&
        dados.candidates[0].content.parts.find(
          (p) => p.inlineData && p.inlineData.data);
      if (!parte) continue;
      const pcm = Buffer.from(parte.inlineData.data, "base64");
      if (!pcm.length || pcm.length > TETO_AUDIO_BYTES * 4)
        continue;
      const ogg = await converter(pcm);
      if (ogg && ogg.length) return {
        dados: ogg, mimetype: "audio/ogg; codecs=opus" };
    } catch { /* tenta a proxima chave */ }
  }
  return null;
}

// Pai pediu voz do jeito dele, ou mandou audio: responde
// tambem falando. Transcrever nao e falar.
function querVoz(textoBruto, tipo) {
  if (tipo === "audio") return true;
  const t = String(textoBruto || "").toLowerCase();
  if (/transcrev|escreve em texto/.test(t)) return false;
  return /(fala|fale|falando|voz|áudio|audio|ouvir|escutar)/
    .test(t);
}

module.exports = { gerarVoz, gerarVozGemini, textoPraFalar,
  textoPraLer, partirLeitura, ehPedidoLeitura,
  querVoz, pcmPraOgg, mp3PraOgg, TETO_LETRAS_FALA };
