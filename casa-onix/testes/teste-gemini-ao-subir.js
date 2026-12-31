// Prova do teste automatico das duas Gemini ao subir
// (correcao do pai, 2026-12-30): casa testa sozinha uma
// vez, /health mostra so [ok/erro, ok/erro], sem valor
// de chave, sem nome de variavel, sem conteudo. Chaves
// aqui sao FALSAS, fetch da Gemini e falso local.
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste";
delete process.env.MONGODB_URI;
process.env.GEMINI_API_KEY = "chave-falsa-um";
delete process.env.GEMINI_API_KEY_1;
process.env.GEMINI_API_KEY_2 = "chave-falsa-dois";
const fetchDeVerdade = global.fetch;
global.fetch = async (url, opcoes = {}) => {
  if (!String(url).includes("generativelanguage"))
    return fetchDeVerdade(url, opcoes);
  const chave = opcoes.headers["x-goog-api-key"];
  const status = chave === "chave-falsa-dois" ? 429 : 200;
  return {
    ok: status === 200, status,
    json: async () => status === 200
      ? { candidates: [{ content: { parts: [
          { text: "ok" }] } }] }
      : { error: { message: "falha falsa" } },
  };
};
const { servidor, testarGeminiAoSubir } = require("../server");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}

servidor.listen(0, async () => {
  const base = "http://127.0.0.1:" + servidor.address().port;
  let saude = await fetch(base + "/health").then((r) => r.json());
  confere("health nasce mostrando testando",
    JSON.stringify(saude.gemini) ===
      JSON.stringify(["testando", "testando"]));

  const estado = await testarGeminiAoSubir();
  confere("teste ao subir: primeira ok, segunda erro",
    JSON.stringify(estado) ===
      JSON.stringify(["ok", "erro"]));
  saude = await fetch(base + "/health").then((r) => r.json());
  confere("health mostra so o estado das duas",
    JSON.stringify(saude.gemini) ===
      JSON.stringify(["ok", "erro"]) && saude.ok === true);
  confere("health sem valor nem nome de variavel",
    !JSON.stringify(saude).includes("chave-falsa") &&
    !JSON.stringify(saude).includes("GEMINI_API_KEY"));

  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY_2;
  const semChave = await testarGeminiAoSubir();
  confere("sem variavel: sem_chave honesto nas duas",
    JSON.stringify(semChave) ===
      JSON.stringify(["sem_chave", "sem_chave"]));

  const porta = await fetch(base + "/bibliotecario/teste");
  confere("porta do botao continua 401 sem chave",
    porta.status === 401);

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  process.exit(passou === total ? 0 : 1);
});
