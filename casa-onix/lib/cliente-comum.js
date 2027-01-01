// Pessoa comum nao e chamada de "pai". Tudo aqui, num
// lugar so. Mexe apenas na primeira linha (o cabecalho
// que o codigo escreve): o conteudo do arquivo fica
// igual. "Pai Rico, Pai Pobre" tambem fica igual.

function neutralizar(texto) {
  const linhas = String(texto).split("\n");
  linhas[0] = linhas[0]
    .replace(/, pai(?=[:.]|, sem )/g, "");
  return linhas.join("\n");
}

// Envolve um responder(armario, pergunta, nivel, ...).
function paraComum(responder) {
  return async (...args) => {
    const r = await responder(...args);
    const nivel = args[2] || "so_pai";
    if (nivel === "so_pai" || !r ||
        typeof r.resposta !== "string") return r;
    return { ...r, resposta: neutralizar(r.resposta) };
  };
}

module.exports = { paraComum, neutralizar };
