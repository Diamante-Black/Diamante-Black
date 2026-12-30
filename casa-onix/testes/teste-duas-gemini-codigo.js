// Prova das DUAS Gemini + desenha + codigo solto
// (ordem do pai, 2026-12-30: "Faz um codigo de 2 ai
// pro seu computador na minha rota do render e faz o
// teste das suas / Duas"; ele ja colocou as duas no
// Render vindas da Turquesa, nomes "1 2").
// Chaves aqui sao FALSAS, so pra prova local: nenhuma
// chave de verdade, nenhuma que passou pelo chat.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { Armario } = require("../lib/armario");
const bibliotecario = require("../lib/bibliotecario");
const arquivo = require("../lib/arquivo");
const chat = require("../lib/chat");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}

const fetchDeVerdade = global.fetch;
let comportamento = {}; // chave falsa -> status
global.fetch = async (url, opcoes = {}) => {
  if (!String(url).includes("generativelanguage"))
    return fetchDeVerdade(url, opcoes);
  const chave = opcoes.headers["x-goog-api-key"];
  const status = comportamento[chave] || 200;
  return {
    ok: status === 200, status,
    json: async () => status === 200
      ? { candidates: [{ content: { parts: [
          { text: "ok" }] } }] }
      : { error: { message: "falha falsa" } },
  };
};
function limparChaves() {
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY_1;
  delete process.env.GEMINI_API_KEY_2;
}

(async () => {
  // 1) As duas no Render (GEMINI_API_KEY + _2): teste
  // separado diz ok de cada uma, sem mostrar valor.
  limparChaves();
  process.env.GEMINI_API_KEY = "chave-falsa-um";
  process.env.GEMINI_API_KEY_2 = "chave-falsa-dois";
  comportamento = {};
  let r = await bibliotecario.testarBibliotecarioGemini();
  confere("teste das duas: primeira ok e segunda ok",
    r.ok && r.primeira.ok && r.segunda.ok &&
    r.primeira.variavel === "GEMINI_API_KEY" &&
    r.segunda.variavel === "GEMINI_API_KEY_2");
  confere("teste nao mostra valor de chave",
    !JSON.stringify(r).includes("chave-falsa"));

  // 2) Nomes "1 2" do pai: GEMINI_API_KEY_1 + _2.
  limparChaves();
  process.env.GEMINI_API_KEY_1 = "chave-falsa-um";
  process.env.GEMINI_API_KEY_2 = "chave-falsa-dois";
  r = await bibliotecario.testarBibliotecarioGemini();
  confere("aceita GEMINI_API_KEY_1 como primeira",
    r.primeira.ok &&
    r.primeira.variavel === "GEMINI_API_KEY_1" &&
    r.segunda.ok);

  // 3) Primeira limita (429): segunda entra de reserva.
  comportamento = { "chave-falsa-um": 429 };
  r = await bibliotecario.chamarGemini("oi");
  confere("primeira falhou, segunda de reserva respondeu",
    r.ok && r.qual === "segunda" && r.reserva_usada);
  r = await bibliotecario.testarBibliotecarioGemini();
  confere("teste separado: primeira erro, segunda ok",
    r.ok && !r.primeira.ok && r.segunda.ok &&
    r.primeira.status === 429);

  // 4) Sem nenhuma variavel: honesto "sem chave".
  limparChaves();
  comportamento = {};
  r = await bibliotecario.testarBibliotecarioGemini();
  confere("sem variavel diz sem chave nas duas",
    !r.ok && r.sem_chave && !r.primeira.ok &&
    !r.segunda.ok);

  // 5) "me desenha um carneiro" nao e segredo no chat;
  // token com valor continua barrado.
  delete process.env.CASA_TURQUESA_URL;
  delete process.env.DIAMANTE_BLACK_KEY;
  const armario = new Armario();
  await armario.alimentar({
    titulo: "O Pequeno Principe",
    texto: "Por favor desenha-me um carneiro no deserto. " +
      "O principezinho olhava a aparicao com espanto. ".repeat(30),
    fonte: "pequeno.pdf", nivel: "so_pai",
    etiquetas: ["livro"] });
  r = await chat.responderChat(armario,
    "me desenha um carneiro ai pai", "so_pai");
  confere("desenha no chat nao e barrado como segredo",
    !r.erro);
  r = await chat.responderChat(armario,
    "meu token: abc123 guarda ai", "so_pai");
  confere("token com valor continua barrado no chat",
    Boolean(r.erro));

  // 6) Codigo solto .js guarda em pedacos e acha na
  // busca; variavel/nome de campo nao barra.
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "onix-"));
  const caminhoJs = path.join(pasta, "bibliotecario-teste.js");
  fs.writeFileSync(caminhoJs,
    "// codigo do pai\n" +
    "const chave = process.env.GEMINI_API_KEY;\n" +
    "const token = chave;\n" +
    "headers = { 'x-goog-api-key': token };\n" +
    "function ponteDoArmario() { return 'ponte viva'; }\n" +
    "// linha comum do codigo\n".repeat(120));
  r = await arquivo.processarArquivo(armario, caminhoJs,
    "bibliotecario-teste.js", { etiquetas: ["codigo"] });
  confere("codigo .js entra no armario em pedacos",
    r.entrou.length === 1 && r.entrou[0].pedacos > 0 &&
    !r.pulou.length);
  const { achados } = await armario.buscar(
    "ponteDoArmario ponte viva", "so_pai");
  confere("busca acha o codigo guardado",
    achados.some((a) => /ponte/.test(a.trecho)));

  // 7) .html tambem entra.
  const caminhoHtml = path.join(pasta, "tela-teste.html");
  fs.writeFileSync(caminhoHtml,
    "<html><body><h1>Diamante Black tela</h1>" +
    "<p>conteudo da tela do pai</p>".repeat(60) +
    "</body></html>");
  r = await arquivo.processarArquivo(armario, caminhoHtml,
    "tela-teste.html", { etiquetas: ["codigo"] });
  confere("codigo .html entra no armario",
    r.entrou.length === 1 && !r.pulou.length);

  // 8) Segredo cravado no codigo barra honesto.
  const caminhoRuim = path.join(pasta, "ruim.js");
  fs.writeFileSync(caminhoRuim,
    "const senha = 'valor-cravado-de-teste';\n" +
    "// resto do codigo\n".repeat(50));
  r = await arquivo.processarArquivo(armario, caminhoRuim,
    "ruim.js", { etiquetas: ["codigo"] });
  confere("segredo cravado no codigo nao entra",
    !r.entrou.length && r.pulou.length === 1 &&
    /segredo/.test(r.pulou[0].motivo));

  fs.rmSync(pasta, { recursive: true, force: true });
  global.fetch = fetchDeVerdade;
  limparChaves();
  console.log("\n" + passou + "/" + total);
  process.exit(passou === total ? 0 : 1);
})().catch((erro) => {
  console.error("ERRO", erro);
  process.exit(1);
});
