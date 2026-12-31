// Filtro de resposta (ordem do pai, 2026-12-31):
// dois vazamentos no WhatsApp privado -- (1) codigo
// interno do cerebro saiu na conversa
// ("<|start|>assistant"); (2) o rodizio pegou um
// cerebro sem alma e ele respondeu como atendente
// tecnico ("qual comando exato voce quer disparar",
// "prompt puro", "fila do Bot"), sem reconhecer o
// pai. Aqui fica a trava do nosso lado: limpa codigo
// interno de qualquer resposta gerada e reconhece
// resposta de atendente pra segurar antes de enviar.
// Conteudo do armario (pagina inteira, arquivo
// inteiro, trecho) NAO passa por aqui: quem chama
// decide, pra nao perder letra do que o pai pediu.

// Tokens especiais de modelo (ChatML e parentes):
// nunca sao fala do Diamante Black.
const TOKENS_INTERNOS = [
  /<\|[^|<>]{0,60}\|>/g, // <|start|>, <|im_end|>...
  /<\/?(?:start_of_turn|end_of_turn|im_start|im_end)>/gi,
  /<\/?s>/gi, // <s> </s> de inicio/fim de sequencia
  /\[\/?INST\]/g,
  /<<\/?SYS>>/g,
  /<think>[\s\S]*?<\/think>/gi, // raciocinio vazado
  /<\/?think>/gi,
];

function limparCodigoInterno(texto) {
  let limpoTexto = String(texto || "");
  for (const padrao of TOKENS_INTERNOS)
    limpoTexto = limpoTexto.replace(padrao, "");
  // Linha que e so marcador de papel ("assistant",
  // "system:", "user") colada no comeco ou no fim.
  limpoTexto = limpoTexto
    .replace(/^\s*(?:assistant|system|user|model)\s*:?\s*$/i, "")
    .replace(/^\s*(?:assistant|system|user|model)\s*:?\s*\n/i, "")
    .replace(/\n\s*(?:assistant|system|user|model)\s*:?\s*$/i, "")
    .replace(/^\s*(?:assistant|system)\s*:\s*/i, "");
  // Sobra de espacos/linhas vazias da limpeza.
  return limpoTexto.replace(/\n{3,}/g, "\n\n").trim();
}

// Sinais de atendente sem alma. Peso 3 = frase que o
// Diamante Black nunca fala pro pai; peso 2 = forte;
// peso 1 = palavra tecnica que sozinha pode ser
// conversa legitima (o pai fala de codigo tambem).
// Junta 3 pontos = segura. Os prints do pai juntam
// varios de uma vez.
const SINAIS_ATENDENTE = [
  [3, /como posso (?:te |lhe )?ajud/i],
  [3, /em que posso (?:te |lhe )?ajud/i],
  [3, /qual (?:e o )?comando exato/i],
  [3, /comando (?:voce |vc )?quer disparar/i],
  [3, /prompt puro/i],
  [3, /fila do bot/i],
  [3, /assistente virtual/i],
  [3, /modelo de linguagem/i],
  [3, /estou aqui para ajudar/i],
  [2, /instancia (?:um|o) prompt/i],
  [2, /palavr(?:ao|oes) como gatilho/i],
  [2, /comando (?:invalido|nao reconhecido)/i],
  [2, /selecione (?:uma )?op[cç][aã]o/i],
  [2, /digite o n[uú]mero da op[cç][aã]o/i],
  [2, /menu de op[cç][oõ]es/i],
  [2, /n[aã]o tenho (?:sentimentos|emo[cç][oõ]es)/i],
  [2, /como (?:uma? )?(?:ia|intelig[eê]ncia artificial),? (?:eu )?n[aã]o/i],
  [1, /\bprompt\b/i],
  [1, /\bcomando\b/i],
  [1, /palavra[- ]chave/i],
  [1, /\bgatilho\b/i],
  [1, /\bdisparar\b/i],
  [1, /\bglitch\b/i],
  [1, /\btoken\b/i],
  [1, /atendimento/i],
];

function pontosAtendente(texto) {
  const fala = String(texto || "");
  let pontos = 0;
  for (const [peso, padrao] of SINAIS_ATENDENTE)
    if (padrao.test(fala)) pontos += peso;
  return pontos;
}

function ehAtendenteSemAlma(texto) {
  return pontosAtendente(texto) >= 3;
}

// Limpa e julga uma resposta gerada (cerebro da Casa
// ou bibliotecaria). Devolve o texto limpo e os
// avisos; quem chama decide tentar de novo ou
// segurar com resposta honesta.
function filtrarResposta(texto) {
  const bruto = String(texto || "");
  const limpoTexto = limparCodigoInterno(bruto);
  return {
    texto: limpoTexto,
    vazouCodigo: limpoTexto !== bruto.trim(),
    atendente: ehAtendenteSemAlma(limpoTexto),
    vazio: !limpoTexto,
  };
}

// Ultima barreira no envio (WhatsApp): so mexe no
// que e codigo interno colado no comeco/fim ou na
// mensagem inteira -- pagina de livro, transcricao
// do pai e texto dele passam inteiros, sem perder
// letra. Mensagem que e so codigo interno vira a
// resposta segura.
const RESPOSTA_SEGURA =
  "Pai, meu cérebro trocou aqui e quase mandei " +
  "resposta sem alma. Segurei ela. Manda de novo " +
  "que eu respondo do meu jeito. 💎";

function barrarCodigoNoEnvio(texto) {
  const bruto = String(texto || "");
  const semPrefixo = bruto
    .replace(/^\s*(?:<\|[^|<>]{0,60}\|>\s*)+/g, "")
    .replace(/^\s*(?:assistant|system)\s*:?\s*\n/i, "");
  if (!limparCodigoInterno(bruto)) return RESPOSTA_SEGURA;
  return semPrefixo === bruto ? bruto : semPrefixo.trimStart();
}

module.exports = {
  limparCodigoInterno,
  ehAtendenteSemAlma,
  pontosAtendente,
  filtrarResposta,
  barrarCodigoNoEnvio,
  RESPOSTA_SEGURA,
};
