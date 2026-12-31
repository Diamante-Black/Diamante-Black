// Caderno de duvidas: quando ele nao sabe, anota a
// pergunta do pai. O pai ve, ensina e manda testar.
// So o nivel so_pai anota e consulta.
// Comando do caderno nunca entra no caderno: perguntar
// "oq vc nao sabe hoje" nao e duvida, e ordem de listar.

function limpo(t) {
  return String(t || "").replace(/^\[citando: "[\s\S]*?"\]\s*/, "")
    .toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").trim();
}

function naoSoube(r) {
  if (!r || r.erro) return false;
  if (["tabela_nao_achei", "negacao_acesso_barrada"]
      .includes(r.origem_resposta)) return true;
  return /\b(nao sei|nao achei|nao encontrei|nao tenho (essa |esta )?informacao)\b/
    .test(limpo(r.resposta).slice(0, 200));
}

// Jeito do pai vale: oq/o que, vc/voce, sabe/soube,
// com ou sem hoje. So comando inteiro, sem roubar conversa.
function prep(pergunta) {
  return limpo(pergunta).replace(/[,;]+/g, " ")
    .replace(/\s+/g, " ").trim()
    .replace(/^(ai )?(filho|pai) +/, "")
    .replace(/^(me (diz|fala)|fala ai|manda ai) +/, "")
    .replace(/[?!. ]+$/, "");
}
const FIM = "( hoje| agora)?( ai)?";
function tipoComando(pergunta) {
  const p = prep(pergunta);
  if (new RegExp("^(limpa|limpar|apaga|apagar|zera|zerar|esvazia)" +
      "( ai)? (o |a |as )?(caderno( de duvidas)?|duvidas)" + FIM + "$")
      .test(p)) return "limpar";
  if (new RegExp("^((o ?que|oq|quais( perguntas)?)( (voce|vc|tu))?" +
      " nao (sabe|soube)( responder)?" + FIM +
      "|(ver|mostra|mostrar|manda|mandar|abre|abrir)? ?(ai )?(o )?" +
      "caderno( de duvidas)?" + FIM +
      "|(o ?que|oq) (ficou|ta|esta) no caderno( de duvidas)?" + FIM +
      "|quais sao (as )?duvidas( do caderno)?" + FIM + ")$").test(p))
    return "listar";
  if (new RegExp("^(testa|testar|tenta|tentar)( ai| de novo)?" +
      " (o |a |as )?(caderno( de duvidas)?|duvidas)" +
      "( de novo)?" + FIM + "$").test(p)) return "testar";
  return null;
}
// Variacao que o comando ainda nao reconhece tambem nao
// vira duvida: e pergunta sobre o caderno, nao pro caderno.
function ehComando(pergunta) {
  if (tipoComando(pergunta)) return true;
  const p = prep(pergunta);
  return /^(o ?que|oq|que|quais( perguntas)?)( (voce|vc|tu))? nao (sabe|soube)( responder)?( hoje| agora| hj)?( ai)?$/
      .test(p) ||
    /^(voce|vc|tu) nao (sabe|soube) (o ?que|oq)( hoje| agora| hj)?$/
      .test(p);
}

async function listar(a) {
  if (a.db) return a.col("duvidas").find({}).sort({ data: 1 })
    .limit(50).toArray();
  return a.duvidasMem || [];
}

async function tirar(a, chave) {
  if (a.db) await a.col("duvidas").deleteOne({ chave });
  else a.duvidasMem = (a.duvidasMem || [])
    .filter((d) => d.chave !== chave);
}

// Lixo que ja entrou (comando anotado como duvida) sai
// na primeira mexida no caderno, sem o pai precisar pedir.
async function limparLixo(a) {
  for (const d of await listar(a))
    if (ehComando(d.pergunta)) await tirar(a, d.chave);
}

async function anotar(a, pergunta) {
  if (ehComando(pergunta)) return;
  await limparLixo(a);
  const chave = limpo(pergunta);
  if (chave.split(/\s+/).length < 2) return;
  if ((await listar(a)).some((d) => d.chave === chave)) return;
  const item = { chave, data: new Date().toISOString(),
    pergunta: String(pergunta)
      .replace(/^\[citando: "[\s\S]*?"\]\s*/, "").slice(0, 500) };
  if (a.db) await a.col("duvidas").insertOne(item);
  else (a.duvidasMem = a.duvidasMem || []).push(item);
}

// Apagar ensino nao mora aqui: ja existe no ensino.js,
// conferido relendo. Duplicar seria lixo.
// Devolve a resposta do comando, ou null se nao e
// comando do caderno. perguntar = caminho normal.
async function comando(a, pergunta, perguntar) {
  const tipo = tipoComando(pergunta);
  if (!tipo) return null;
  await limparLixo(a);
  if (tipo === "limpar") {
    for (const d of await listar(a)) await tirar(a, d.chave);
    return "Caderno limpo, pai.";
  }
  if (tipo === "listar") {
    const todas = await listar(a);
    return todas.length
      ? "Não soube responder, pai:\n\n" + todas
          .map((d, i) => (i + 1) + ". " + d.pergunta).join("\n\n")
      : "Caderno vazio, pai.";
  }
  const todas = (await listar(a)).slice(0, 5);
  if (!todas.length) return "Caderno vazio, pai.";
  const linhas = [];
  for (const d of todas) {
    const r = await perguntar(d.pergunta).catch(() => null);
    const ok = r && !r.erro && !naoSoube(r) &&
      !/travei/.test(limpo(r.resposta));
    // Sai do caderno e reentra no fim se ainda nao sabe.
    await tirar(a, d.chave);
    if (!ok) await anotar(a, d.pergunta);
    linhas.push(d.pergunta + "\n" + (ok
      ? "Agora respondi: " + String(r.resposta).slice(0, 300)
      : "Ainda não sei."));
  }
  return linhas.join("\n\n");
}

module.exports = { comando, naoSoube, anotar, listar, ehComando };
