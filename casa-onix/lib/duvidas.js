// Caderno de duvidas: quando ele nao sabe, anota a
// pergunta do pai. O pai ve, ensina e manda testar.
// So o nivel so_pai anota e consulta.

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

async function listar(a) {
  if (a.db) return a.col("duvidas").find({}).sort({ data: 1 })
    .limit(50).toArray();
  return a.duvidasMem || [];
}

async function anotar(a, pergunta) {
  const chave = limpo(pergunta);
  if (chave.split(/\s+/).length < 2) return;
  if ((await listar(a)).some((d) => d.chave === chave)) return;
  const item = { chave, data: new Date().toISOString(),
    pergunta: String(pergunta)
      .replace(/^\[citando: "[\s\S]*?"\]\s*/, "").slice(0, 500) };
  if (a.db) await a.col("duvidas").insertOne(item);
  else (a.duvidasMem = a.duvidasMem || []).push(item);
}

async function tirar(a, chave) {
  if (a.db) await a.col("duvidas").deleteOne({ chave });
  else a.duvidasMem = (a.duvidasMem || [])
    .filter((d) => d.chave !== chave);
}

// Apagar ensino nao mora aqui: ja existe no ensino.js,
// conferido relendo. Duplicar seria lixo.
// Devolve a resposta do comando, ou null se nao e
// comando do caderno. perguntar = caminho normal.
async function comando(a, pergunta, perguntar) {
  const p = limpo(pergunta).replace(/^(filho|pai)[, ]+/, "")
    .replace(/[?!.]+$/, "");
  if (/^limpa(r)? (o )?caderno( de duvidas)?$/.test(p)) {
    for (const d of await listar(a)) await tirar(a, d.chave);
    return "Caderno limpo, pai.";
  }
  if (/^(o que (voce|vc) nao soube( hoje)?|(ver |mostra )?(o )?caderno( de duvidas)?)$/.test(p)) {
    const todas = await listar(a);
    return todas.length
      ? "Não soube responder, pai:\n\n" + todas
          .map((d, i) => (i + 1) + ". " + d.pergunta).join("\n\n")
      : "Caderno vazio, pai.";
  }
  if (/^testa(r)? (o )?caderno( de duvidas)?$/.test(p)) {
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
  return null;
}

module.exports = { comando, naoSoube, anotar, listar };
