// Diagnostico Gemini: erro mostra codigo e motivo,
// chave com espaco/aspas limpa, 404 tenta modelo reserva.
// Chaves falsas, fetch falso local.
process.env.GEMINI_API_KEY_1 = '  "chave-falsa-um"  ';
process.env.GEMINI_API_KEY_2 = "chave-falsa-dois";
delete process.env.GEMINI_API_KEY;
const chamadas = [];
global.fetch = async (url, opcoes = {}) => {
  const chave = opcoes.headers["x-goog-api-key"];
  chamadas.push({ url: String(url), chave });
  let status = 200, corpo = { candidates: [{ content:
    { parts: [{ text: "ok" }] } }] };
  if (chave === "chave-falsa-um" &&
      String(url).includes("gemini-flash-latest")) {
    status = 404;
    corpo = { error: { message: "model not found" } };
  }
  if (chave === "chave-falsa-dois" &&
      String(url).endsWith("/v1beta/models")) {
    status = 200;
    corpo = { models: [
      { name: "models/gemini-3.5-flash-lite" },
      { name: "models/gemini-2.5-flash" }] };
  } else if (chave === "chave-falsa-dois" &&
      String(url).includes("/interactions")) {
    status = 400;
    corpo = { error: { message: "interactions recusou" } };
  } else if (chave === "chave-falsa-dois") {
    status = 403;
    corpo = { error: { message:
      "API key not valid AIzaFAKEFAKEFAKE" } };
  }
  return { ok: status === 200, status,
    json: async () => corpo };
};
const b = require("../lib/bibliotecario");
let passou = 0, total = 0;
const confere = (nome, ok) => { total++;
  if (ok) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome); };

(async () => {
  const r = await b.testarBibliotecarioGemini();
  confere("primeira: espaco/aspas limpos e 404 cai pro reserva",
    r.primeira.ok === true &&
    r.primeira.modelo === "gemini-2.5-flash" &&
    chamadas[0].chave === "chave-falsa-um");
  confere("segunda: erro 403 com codigo e motivo simples",
    r.segunda.ok === false && r.segunda.codigo === 403 &&
    /chave recusada/.test(r.segunda.motivo));
  confere("motivo nao vaza valor de chave",
    !JSON.stringify(r).includes("AIzaFAKE"));
  confere("recado resume codigo das duas",
    /primeira chave: ok/.test(r.recado) &&
    /segunda chave: erro 403/.test(r.recado));
  confere("reserva listou modelos e tentou interactions",
    r.segunda.reserva &&
    r.segunda.reserva.modelos_liberados
      .includes("gemini-3.5-flash-lite") &&
    chamadas.some((c) => c.url.includes("/interactions")));
  confere("motivo 429 e cota em portugues",
    /limite\/cota/.test(b.motivoGemini(429, {})));
  console.log("\n" + passou + "/" + total + " provas passaram");
  process.exit(passou === total ? 0 : 1);
})();
