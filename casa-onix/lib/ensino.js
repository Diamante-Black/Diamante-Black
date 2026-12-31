// Ensino pela conversa (prova do pai, 2026-12-31
// 14:49-14:55): ele ensinou "o bolo leva tres ovos",
// corrigiu "leva quatro ovos", perguntou "quantos ovos
// vao nos bolos?" e ele enrolou sem responder quatro.
// Causa: ensinar pela conversa nao salvava nada; a
// correcao so entrava por rota interna sem botao.
// Agora, do jeito dele, sem frase bonita:
//   aprende: ... / guarda isso: ... / anota ai ...
//   corrige: o certo e ... / o certo e ...
//   correcao natural curta depois de ensinar
//     ("leva quatro ovos" depois de "o bolo leva
//     tres ovos") tambem salva.
// Salva de verdade nas regras do armario, confere
// gravado relendo antes de dizer que anotou, e a
// proxima pergunta usa a correcao (regrasPara).
// Nunca fingir que anotou sem gravar. So o pai
// ensina: nivel diferente de so_pai nao grava.

function limpo(texto) {
  return String(texto || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}
function falaLimpa(texto) {
  return String(texto || "")
    .replace(/^\[citando: "[^"]*"\]\s*/, "")
    .trim();
}
function palavrasDe(texto) {
  return limpo(texto).split(/[^a-z0-9]+/).filter(Boolean);
}
const VAZIAS = new Set(["o", "a", "os", "as", "um", "uma",
  "de", "do", "da", "dos", "das", "em", "no", "na", "nos",
  "nas", "e", "que", "pra", "para", "com", "por", "se",
  "ao", "aos", "ele", "ela", "isso", "esse", "essa"]);
function significativas(texto) {
  return palavrasDe(texto).filter((p) => !VAZIAS.has(p));
}

// Tira o comando da frente de uma frase guardada no
// historico, pra achar a frase ensinada de verdade.
function fraseEnsinada(texto) {
  const fala = falaLimpa(texto);
  const semComando = fala.replace(
    /^(aprende|aprender|guarda|guardar|anota|anotar|memoriza|lembra|corrige|corrigir)\b[^:\n]{0,24}:\s*/i,
    "").replace(
    /^(aprende|guarda|anota|memoriza|lembra|corrige)\s+(isso|ai|aí)\b[\s:,]*/i,
    "").replace(/^o certo (é|e)\s+/i, "");
  // Prefacio de teste/anuncio nao e o ensino: fica a
  // ultima frase, que e o que ele ensinou.
  const partes = semComando.split(/\n+|(?<=[.!])\s+/)
    .map((p) => p.trim()).filter(Boolean);
  return (partes.at(-1) || semComando).replace(/[.!]+$/, "").trim();
}

// Fragmento de correcao ("leva quatro ovos") colado na
// frase base ("o bolo leva tres ovos") vira frase
// inteira ("o bolo leva quatro ovos"), pra busca
// achar depois pela pergunta do pai.
function colarNaBase(base, fragmento) {
  const frag = String(fragmento || "").trim()
    .replace(/[.!]+$/, "");
  if (!base) return frag;
  const basePalavras = String(base).trim().split(/\s+/);
  const fragPalavras = frag.split(/\s+/);
  const baseLimpa = basePalavras.map(limpo);
  const fragLimpa = fragPalavras.map(limpo);
  // Fragmento ja e a frase inteira (ou maior): fica ele.
  const compartilhadas = fragLimpa.filter(
    (p) => baseLimpa.includes(p)).length;
  if (fragPalavras.length >= basePalavras.length &&
      compartilhadas >= Math.ceil(basePalavras.length / 2))
    return frag;
  // Ancora: primeira palavra do fragmento que existe na
  // base. O que vem antes dela na base completa o
  // fragmento, descontando o que o fragmento ja traz
  // antes da ancora ("quatro ovos": ancora "ovos",
  // base ate antes de "tres" + fragmento).
  for (let i = 0; i < fragLimpa.length; i++) {
    const j = baseLimpa.indexOf(fragLimpa[i]);
    if (j === -1) continue;
    const prefixo = basePalavras.slice(0, Math.max(0, j - i));
    if (!prefixo.length) return frag;
    return (prefixo.join(" ") + " " + frag).trim();
  }
  return frag;
}

// Comando explicito do jeito dele. Devolve
// { tipo: "ensino"|"correcao", certo, errado } ou null.
function detectarComando(texto) {
  const fala = falaLimpa(texto);
  if (!fala || fala.includes("?")) return null;
  let m = fala.match(
    /^(?:pai[, ]*)?(aprende|aprender|guarda|guardar|anota|anotar|memoriza|lembra)\b([^:\n]{0,24}):\s*(.+)$/is);
  if (m && m[3].trim()) return { tipo: "ensino",
    certo: fraseEnsinada(m[3]), errado: "" };
  m = fala.match(
    /^(aprende|guarda|anota|memoriza|lembra)\s+(isso|ai|aí)\b[\s:,]+(.+)$/is);
  if (m && m[3].trim()) return { tipo: "ensino",
    certo: fraseEnsinada(m[3]), errado: "" };
  m = fala.match(
    /^(corrige|corrigir)\b([^:\n]{0,24}):\s*(?:o certo (?:é|e)\s+)?(.+)$/is);
  if (m && m[3].trim()) return { tipo: "correcao",
    certo: fraseEnsinada(m[3]), errado: "" };
  m = fala.match(/^corrige\s+(isso|ai|aí)\b[\s:,]+(?:o certo (?:é|e)\s+)?(.+)$/is);
  if (m && m[2].trim()) return { tipo: "correcao",
    certo: fraseEnsinada(m[2]), errado: "" };
  m = fala.match(
    /^n[aã]o (?:é|e)\s+(.+?)[,;]\s*(?:o certo\s+)?(?:é|e)\s+(.+)$/is);
  if (m) return { tipo: "correcao",
    errado: fraseEnsinada(m[1]), certo: fraseEnsinada(m[2]) };
  m = fala.match(/^o certo (?:é|e)\s+(.+)$/is);
  if (m && m[1].trim()) return { tipo: "correcao",
    certo: fraseEnsinada(m[1]), errado: "" };
  return null;
}

const PEDIDO = /\b(manda|quero|qual|quais|quantos|quantas|como|onde|quando|quem|cade|mostra|traz|gera|desenha|leia|fala|procura|busca|lista|explica|conta|historico|conversou|oq)\b/;
// Correcao natural troca um valor (numero, sim/nao,
// tempo). Frase parecida sem trocar valor e papo,
// nao ensino: nao intercepta conversa comum.
const VALOR = new Set(["zero", "um", "dois", "duas", "tres",
  "quatro", "cinco", "seis", "sete", "oito", "nove", "dez",
  "onze", "doze", "treze", "catorze", "quinze", "dezesseis",
  "dezessete", "dezoito", "dezenove", "vinte", "trinta",
  "quarenta", "cinquenta", "sessenta", "setenta", "oitenta",
  "noventa", "cem", "cento", "mil", "sim", "nao",
  "hoje", "amanha", "ontem"]);
function ehValor(p) { return VALOR.has(p) || /^\d+$/.test(p); }
// Correcao natural: frase curta, sem pergunta nem
// pedido, que repete a frase anterior trocando um
// pedaco ("leva quatro ovos" depois de "o bolo leva
// tres ovos"). Conversa comum nao vira memoria: tem
// que encostar na frase ensinada/dita logo antes.
function detectarNatural(texto, historico) {
  const fala = falaLimpa(texto);
  if (!fala || fala.includes("?")) return null;
  const palavras = palavrasDe(fala);
  if (palavras.length < 2 || palavras.length > 10) return null;
  if (PEDIDO.test(limpo(fala))) return null;
  const trocas = Array.isArray(historico) ? historico : [];
  for (let i = trocas.length - 1; i >= 0 && i >= trocas.length - 3; i--) {
    const anterior = fraseEnsinada(trocas[i].pergunta);
    if (!anterior || anterior.includes("?")) continue;
    // Pedido ("manda a tabela") nao e frase ensinada:
    // nao serve de base pra correcao.
    if (PEDIDO.test(limpo(anterior))) continue;
    if (limpo(anterior) === limpo(fala)) continue;
    const sigAtual = significativas(fala);
    const sigAnterior = new Set(significativas(anterior));
    const compartilhadas = sigAtual.filter(
      (p) => sigAnterior.has(p));
    const novas = sigAtual.filter((p) => !sigAnterior.has(p));
    const saiuValor = [...sigAnterior]
      .some((p) => ehValor(p) && !sigAtual.includes(p));
    // Repete pelo menos metade do que disse e troca
    // um valor: e correcao, nao papo novo.
    if (compartilhadas.length >= 2 &&
        compartilhadas.length >= Math.ceil(sigAtual.length / 2) &&
        (novas.some(ehValor) || saiuValor)) {
      return { tipo: "correcao", base: anterior,
        certo: colarNaBase(anterior, fala),
        errado: anterior };
    }
  }
  return null;
}

// Ultima frase ensinada no historico, pra colar
// fragmento de correcao explicita ("corrige: leva
// quatro ovos") na frase inteira.
function ultimaBase(historico) {
  const trocas = Array.isArray(historico) ? historico : [];
  for (let i = trocas.length - 1; i >= 0; i--) {
    const frase = fraseEnsinada(trocas[i].pergunta);
    if (frase && !frase.includes("?") &&
        significativas(frase).length >= 2) return frase;
  }
  return "";
}

async function conferirGravado(armario, certo, nivel) {
  if (!armario.regrasPara) return false;
  const regras = await armario.regrasPara(certo, nivel)
    .catch(() => []);
  return regras.some((r) => limpo(r.trecho)
    .includes(limpo(certo).slice(0, 60)));
}

// Apagar/listar ensinamento (prova do pai, 2026-12-31
// 15:44): pediu "Apaga o ultimo ensinamento ok" e ele
// fingiu que apagou, sem caminho nenhum. Agora apaga
// de verdade das regras, confere apagado relendo e
// mostra qual saiu. Nunca fingir. So o pai apaga.
//   apaga o ultimo ensinamento / apaga o ensino do bolo
//   lista os ensinamentos / o que te ensinei?
function detectarApagarListar(texto) {
  const fala = falaLimpa(texto);
  if (!fala) return null;
  const l = limpo(fala);
  if (/\bconfirma\w*\b[^?]*\bapagou\b/.test(l) ||
      /\bapagou mesmo\b/.test(l))
    return { tipo: "confirma_apagado" };
  if (/\b(lista|listar|mostra|mostrar|quais)\b[^?]*\b(ensinamentos?|ensinos?|correcoes)\b/.test(l) ||
      /\bo que (eu )?te ensinei\b/.test(l) ||
      /\bo que (vc|voce) aprendeu comigo\b/.test(l) ||
      /\b(lista|mostra)\b[^?]*\bo que\b[^?]*\b(ensinei|aprendeu)\b/.test(l))
    return { tipo: "listar" };
  const m = l.match(
    /^(?:pai[, ]*|filho[, ]*)?(apaga|apagar|apague|tira|tirar|remove|remover|exclui|excluir|desfaz|desfazer)\b(.+)$/);
  if (!m) return null;
  const resto = m[2];
  if (!/\b(ensinamentos?|ensinos?|correcao|correcoes|ultimo|ultima)\b/.test(resto) &&
      !/\bo que te ensinei\b/.test(resto)) return null;
  const fora = new Set(["o", "a", "os", "as", "um", "uma",
    "ensinamento", "ensinamentos", "ensino", "ensinos",
    "correcao", "correcoes", "ultimo", "ultima", "que",
    "te", "ensinei", "do", "da", "de", "dos", "das",
    "sobre", "ok", "por", "favor", "filho", "pai", "ai"]);
  const assunto = significativas(resto)
    .filter((p) => !fora.has(p));
  return { tipo: "apagar",
    ultimo: /\bultim[oa]\b/.test(resto) || !assunto.length,
    assunto };
}
function raizSimples(p) {
  return p.length > 3 ? p.replace(/s$/, "") : p;
}
function pontosAssunto(assunto, regra) {
  const corpo = new Set(significativas(
    (regra.errado || "") + " " + (regra.certo || ""))
    .map(raizSimples));
  return assunto.map(raizSimples)
    .filter((p) => corpo.has(p)).length;
}
async function tentarApagarListar(armario, pergunta, nivel,
    historico) {
  const pedido = detectarApagarListar(pergunta);
  if (!pedido) return null;
  if (nivel !== "so_pai") {
    return { resposta: "Ensinamento só o pai apaga, sem " +
      "parentesco. Não apaguei nada. 💎",
      cerebro_ligado: false,
      origem_resposta: "ensino_apagar_recusado",
      ensino_apagado: false };
  }
  const lista = armario.listarEnsinamentos
    ? await armario.listarEnsinamentos(nivel).catch(() => null)
    : null;
  if (!lista) {
    return { resposta: "Não consegui olhar os " +
      "ensinamentos, pai — sem fingir. Manda de novo. 💎",
      cerebro_ligado: false,
      origem_resposta: "ensino_apagar_falhou",
      ensino_apagado: false };
  }
  if (pedido.tipo === "confirma_apagado") {
    const trocas = Array.isArray(historico) ? historico : [];
    for (let i = trocas.length - 1; i >= 0; i--) {
      const r = String(trocas[i].resposta || "");
      const saiu = r.match(/Apagado e conferido.*Saiu: (.+)\. Sobrou/);
      if (saiu) return { resposta: "Confirmado, pai 🖤 " +
        "Apaguei mesmo: " + saiu[1] + ". Conferido no armário.",
        cerebro_ligado: false,
        origem_resposta: "ensino_apagado_confirmado",
        ensino_apagado: true };
    }
    const ultimo = lista.at(-1);
    return { resposta: "Não apaguei nada agora, pai — sem " +
      "fingir. " + (ultimo
        ? "O último guardado ainda é: " + ultimo.certo + "."
        : "Não tem ensinamento guardado."),
      cerebro_ligado: false,
      origem_resposta: "ensino_apagado_sem_prova",
      ensino_apagado: false };
  }
  if (pedido.tipo === "listar") {
    if (!lista.length) return { resposta: "Nenhum " +
      "ensinamento guardado ainda, pai. 💎",
      cerebro_ligado: false, origem_resposta: "ensino_lista",
      ensino_apagado: false, ensinamentos: 0 };
    const mostrar = lista.slice(-20);
    const itens = mostrar.map((r, i) =>
      (lista.length - mostrar.length + i + 1) + ". " +
      r.certo).join("\n\n");
    return { resposta: "📚 Ensinamentos guardados (" +
      lista.length + "), pai:\n\n" + itens,
      cerebro_ligado: false, origem_resposta: "ensino_lista",
      ensino_apagado: false, ensinamentos: lista.length };
  }
  if (!lista.length) return { resposta: "Não tem " +
    "ensinamento guardado, pai — não apaguei nada. 💎",
    cerebro_ligado: false,
    origem_resposta: "ensino_apagar_vazio",
    ensino_apagado: false };
  let alvo = null;
  if (pedido.ultimo) {
    alvo = lista.at(-1);
  } else {
    let melhor = 0;
    for (const regra of lista) {
      const pontos = pontosAssunto(pedido.assunto, regra);
      if (pontos >= melhor && pontos > 0) {
        melhor = pontos; alvo = regra;
      }
    }
    if (!alvo || melhor < Math.ceil(pedido.assunto.length / 2)) {
      return { resposta: "Não achei ensinamento de \"" +
        pedido.assunto.join(" ") + "\", pai — não apaguei " +
        "nada. Pede a lista que eu mostro os que tem. 💎",
        cerebro_ligado: false,
        origem_resposta: "ensino_apagar_nao_achei",
        ensino_apagado: false };
    }
  }
  const feito = await armario.apagarEnsinamento(alvo)
    .catch((e) => ({ erro: e.message }));
  const depois = await armario.listarEnsinamentos(nivel)
    .catch(() => null);
  const sumiu = depois && !depois.some((r) =>
    (alvo.id && r.id === alvo.id) ||
    (!alvo.id && r.certo === alvo.certo &&
      r.errado === alvo.errado));
  if (!feito || feito.erro || !feito.apagado ||
      !feito.conferido || !sumiu) {
    return { resposta: "Não consegui apagar, pai — sem " +
      "fingir que apaguei. " +
      ((feito && feito.erro) || "não conferi apagado") +
      ". Manda de novo que eu tento. 💎",
      cerebro_ligado: false,
      origem_resposta: "ensino_apagar_falhou",
      ensino_apagado: false };
  }
  return { resposta: "Apagado e conferido, pai 🖤 Saiu: " +
    alvo.certo + ". Sobrou " + depois.length +
    " ensinamento(s).",
    cerebro_ligado: false, origem_resposta: "ensino_apagado",
    ensino_apagado: true, ensino_apagado_certo: alvo.certo,
    ensinamentos: depois.length };
}

// Tenta ensinar. Devolve null se nao e ensino (segue
// conversa normal) ou { resposta, ... } ja pronto.
async function tentarEnsinar(armario, pergunta, nivel) {
  const fala = falaLimpa(pergunta);
  if (!fala) return null;
  let historico = [];
  try { historico = await armario.historicoChat(nivel); }
  catch { historico = []; }
  const apagarListar = await tentarApagarListar(
    armario, fala, nivel, historico);
  if (apagarListar) return apagarListar;
  const comando = detectarComando(fala);
  // Correcao natural e so do pai: outro nivel segue
  // conversa normal, sem interceptar nem recusar.
  const ensino = comando ||
    (nivel === "so_pai" ? detectarNatural(fala, historico) : null);
  if (!ensino || !ensino.certo) return null;
  if (nivel !== "so_pai") {
    return { resposta: "Ensino só do pai, sem parentesco. " +
      "Não guardei nada. 💎",
      cerebro_ligado: false, origem_resposta: "ensino_recusado",
      ensino_guardado: false };
  }
  let certo = ensino.certo;
  let errado = ensino.errado || "";
  if (ensino.tipo === "correcao" && !ensino.base) {
    const base = ultimaBase(historico);
    if (base && limpo(base) !== limpo(certo)) {
      certo = colarNaBase(base, certo);
      if (!errado) errado = base;
    }
  }
  const gravado = await armario.corrigir(
    { errado, certo, nivel }).catch((e) => ({ erro: e.message }));
  if (!gravado || gravado.erro || !gravado.regra) {
    return { resposta: "Não consegui guardar, pai — sem " +
      "fingir que anotei. " +
      ((gravado && gravado.erro) || "falha ao gravar") +
      ". Manda de novo que eu tento. 💎",
      cerebro_ligado: false, origem_resposta: "ensino_falhou",
      ensino_guardado: false };
  }
  const conferido = await conferirGravado(armario, certo, nivel);
  if (!conferido) {
    return { resposta: "Pai, tentei guardar mas não " +
      "conferi gravado no armário — não vou dizer que " +
      "anotei sem prova. Manda de novo. 💎",
      cerebro_ligado: false, origem_resposta: "ensino_sem_prova",
      ensino_guardado: false };
  }
  const resposta = ensino.tipo === "correcao"
    ? "Corrigido e conferido gravado, pai 🖤 O certo é: " +
      certo + "."
    : "Guardado e conferido gravado, pai 🖤 " + certo + ".";
  return { resposta, cerebro_ligado: false,
    origem_resposta: "ensino_conversa",
    ensino_guardado: true, ensino_certo: certo,
    ensino_errado: errado };
}

module.exports = { tentarEnsinar, detectarComando,
  detectarNatural, detectarApagarListar, colarNaBase,
  fraseEnsinada };
