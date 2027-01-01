// Ouvido rapido (2027-01-01, print do pai: audio de
// 5s travando sempre, madrugada limite 429 e meio-dia
// "travei ouvindo"). Causa: a segunda Gemini entrava
// 1ms depois da primeira -- todo audio gastava as duas
// cotas juntas no mesmo modelo pesado, e as duas
// estouravam os 20s ou o limite ao mesmo tempo.
// Conserto, arquivo proprio (regra do pai):
// - primeira Gemini ouve no modelo leve (flash-lite,
//   rapido e cota separada do modelo pesado);
// - segunda so entra se a primeira demorar 6s, no
//   modelo de sempre; Casa entra depois, igual;
// - segunda rodada troca os modelos e usa o tempo
//   que sobrou do teto total, sem desistir aos 20s.
// Tempos: 20s pra cada um, total 45s (como o pai
// mandou); so a entrada da segunda mudou: 1ms -> 6s.
const MODELO_LEVE = "gemini-flash-lite-latest";

function modeloOuvido(indice, rodada, modeloPadrao) {
  const leve = process.env.GEMINI_OUVIDO_MODELO || MODELO_LEVE;
  const pesado = modeloPadrao || "gemini-flash-latest";
  if (leve === pesado) return pesado;
  // Rodada 0: chave 1 leve, chave 2 pesado.
  // Rodada 1: troca, pra fugir de limite/demora do modelo.
  // (rodadas contam 0 e 1 -- revisao do Claude)
  const primeiraLeve = rodada % 2 === 0;
  return (indice === 0) === primeiraLeve ? leve : pesado;
}

function corpoOuvido(partes) {
  return {
    contents: [{ parts: partes }],
    generationConfig: {
      temperature: 0.2,
      // 8192: audio de 5min nao sai cortado (Claude).
      maxOutputTokens: 8192,
    },
  };
}

// Resposta vale como ouvido? (revisao do Claude,
// 2027-01-01) "Nao consegui ouvir" e FALHA, nao vitoria:
// nao cancela as outras, a proxima chave tenta. E a
// Casa so conta no formato FALADO: -- resposta dela
// conversando nao pode virar "o que o pai falou".
function ouvidoVale(texto, opcoes) {
  const bruto = String(texto || "").trim();
  if (!bruto) return false;
  if (/^n[aã]o consegui ouvir/i.test(bruto)) return false;
  const o = opcoes || {};
  if (o.ehCasa && o.exigeFalado &&
      !/(^|\n)\s*FALADO\s*:/i.test(bruto)) return false;
  return true;
}

module.exports = { MODELO_LEVE, modeloOuvido, corpoOuvido,
  ouvidoVale };
