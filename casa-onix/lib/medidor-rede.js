// So mede: anota chamada pra fora (Gemini, Turquesa) que
// passa de 1s. So servidor, caminho, status e tempo:
// nunca chave, pergunta nem resposta.
const LENTO_MS = 1000;
const fetchAntes = globalThis.fetch;

globalThis.fetch = async function (alvo, opcoes) {
  const inicio = Date.now();
  let status = "erro";
  try {
    const r = await fetchAntes.call(this, alvo, opcoes);
    status = r.status;
    return r;
  } catch (erro) {
    status = erro && erro.name || "erro";
    throw erro;
  } finally {
    const ms = Date.now() - inicio;
    if (ms >= LENTO_MS) {
      try {
        const u = new URL(String(alvo && alvo.url || alvo));
        console.log("[diamante-black][rede-lenta] " +
          JSON.stringify({ host: u.host,
            caminho: u.pathname.slice(0, 80), status, ms }));
      } catch { /* medir nunca atrapalha */ }
    }
  }
};
