// Prova do botao "Testar as duas Gemini" (toque final,
// 2026-12-30): botao na aba Chave, chama a porta admin
// com a chave salva no aparelho, mostra primeira/segunda
// ok ou erro organizado, sem valor de chave na tela.
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste";
delete process.env.MONGODB_URI;
delete process.env.GEMINI_API_KEY;
delete process.env.GEMINI_API_KEY_1;
delete process.env.GEMINI_API_KEY_2;
const { servidor } = require("../server");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}

servidor.listen(0, async () => {
  const base = "http://127.0.0.1:" + servidor.address().port;
  const tela = await fetch(base + "/").then((r) => r.text());

  const abaChave = tela.slice(tela.indexOf('data-abas="chave"'),
    tela.indexOf('data-abas="sempre memoria"'));
  confere("botao na aba Chave, limpo",
    abaChave.includes("Testar as duas Gemini") &&
    abaChave.includes('onclick="testarDuasGemini()"') &&
    abaChave.includes('id="recado-gemini"'));
  confere("funcao chama a porta com a chave salva",
    tela.includes("fetch('/bibliotecario/teste'") &&
    tela.includes("'x-onix-key':chave") &&
    tela.includes("localStorage.getItem('chave-casa-onix')"));
  confere("resultado organizado primeira e segunda",
    tela.includes("Primeira Gemini") &&
    tela.includes("Segunda Gemini") &&
    tela.includes("resultado.ok?'ok':'erro'"));
  confere("sem valor de chave na tela do botao",
    !tela.includes("GEMINI_API_KEY=") &&
    !/AQ\.[A-Za-z0-9_-]{10,}/.test(tela));

  const semChave = await fetch(base + "/bibliotecario/teste");
  confere("porta continua 401 sem chave",
    semChave.status === 401);
  const comChave = await fetch(base + "/bibliotecario/teste",
    { headers: { "x-onix-key": "chave-admin-de-teste" } });
  const dados = await comChave.json();
  confere("com chave salva a porta responde as duas",
    comChave.status === 200 &&
    dados.primeira && dados.segunda &&
    dados.primeira.ok === false &&
    dados.segunda.ok === false &&
    dados.sem_chave === true);
  confere("resposta sem valor de chave",
    !JSON.stringify(dados).includes("chave-admin-de-teste"));

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  process.exit(passou === total ? 0 : 1);
});
