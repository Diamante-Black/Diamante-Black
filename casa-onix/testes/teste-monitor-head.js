// Prova do monitor 24/7 (2026-12-30): o UptimeRobot bate com
// HEAD, nao GET. /health e / respondem HEAD com 200 e sem
// corpo; GET continua igual; porta protegida continua 401.
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste";
process.env.LIGACAO_TURQUESA_KEY = "chave-ligacao-de-teste";
const { servidor } = require("../server");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}

servidor.listen(0, async () => {
  const base = "http://127.0.0.1:" + servidor.address().port;

  const headSaude = await fetch(base + "/health", { method: "HEAD" });
  const corpoHeadSaude = await headSaude.text();
  confere("HEAD /health responde 200 sem corpo",
    headSaude.status === 200 && corpoHeadSaude === "");

  const headRaiz = await fetch(base + "/", { method: "HEAD" });
  const corpoHeadRaiz = await headRaiz.text();
  confere("HEAD / responde 200 sem corpo",
    headRaiz.status === 200 && corpoHeadRaiz === "");

  const getSaude = await fetch(base + "/health").then((r) => r.json());
  confere("GET /health continua igual",
    getSaude.ok === true && getSaude.casa === "onix" &&
    getSaude.banco === "memoria_local_teste");

  const getRaiz = await fetch(base + "/");
  const corpoGetRaiz = await getRaiz.text();
  confere("GET / continua entregando a pagina",
    getRaiz.status === 200 && corpoGetRaiz.length > 0);

  const semChave = await fetch(base + "/documentos");
  confere("porta protegida sem chave continua 401",
    semChave.status === 401);

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  process.exit(passou === total ? 0 : 1);
});
