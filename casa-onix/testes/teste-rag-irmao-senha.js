// Prova do pacote novo do irmao (2026-12-30, sobre o
// commit 879273d) + furo "minha senha e abc123" (exemplo
// falso): rag.js organiza com Gemini falsa, entrega
// arquivo inteiro, rotas da biblioteca so admin, trava
// barra "senha e ..." sem barrar "desenha-me".
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste";
delete process.env.MONGODB_URI;
delete process.env.GEMINI_API_KEY;
delete process.env.GEMINI_API_KEY_1;
delete process.env.GEMINI_API_KEY_2;
const { servidor, armario } = require("../server");
const rag = require("../lib/rag");
const chat = require("../lib/chat");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}

servidor.listen(0, async () => {
  const base = "http://127.0.0.1:" + servidor.address().port;

  // Trava do furo, do jeito que o pai fala.
  confere("senha e abc123 barra",
    rag.SEGREDO.test("minha senha é abc123"));
  confere("token e xyz789 barra",
    rag.SEGREDO.test("meu token e xyz789"));
  confere("chave e a1b2 barra",
    rag.SEGREDO.test("minha chave é a1b2c3"));
  confere("desenha-me passa",
    !rag.SEGREDO.test("desenha-me um carneiro"));
  confere("senha e importante passa (sem valor)",
    !rag.SEGREDO.test("a senha é importante"));
  const barrado = await chat.responderChat(
    armario, "minha senha é abc123", "so_pai");
  confere("chat barra senha e abc123",
    Boolean(barrado.erro));
  await armario.registrarTrocaChat({
    pergunta: "minha senha é abc123",
    resposta: "nao guardo", nivel: "so_pai" });
  const hist = await armario.historicoChat("so_pai");
  confere("historico redige o valor inteiro",
    !JSON.stringify(hist).includes("abc123"));

  // Sem chave Gemini: rag nao finge, devolve null.
  confere("sem chave, rag desligado", rag.ligado() === false);
  confere("sem chave, responder devolve null",
    (await rag.responder(armario, "o que tem no livro?",
      "so_pai")) === null);

  // Arquivo inteiro pedido do jeito do pai.
  const doc = armario.novoDocumentoArquivo({
    titulo: "codigo rag", fonte: "rag.js",
    nivel: "so_pai", etiquetas: ["codigo"],
    impressao_digital: "digital-rag" });
  await armario.guardarPedacos(doc,
    ["parte um do codigo ", "parte dois do codigo"]);
  await armario.registrarDocumento(doc);
  confere("pedido de arquivo reconhecido",
    rag.ehPedidoArquivo("manda o arquivo rag.js ai"));
  const entrega = await rag.entregarArquivo(
    armario, "manda o arquivo rag.js ai", "so_pai");
  confere("entrega arquivo inteiro com botao baixar",
    entrega && entrega.arquivo &&
    entrega.resposta.includes("parte um do codigo"));
  confere("nivel baixo nao recebe arquivo so_pai",
    (await rag.entregarArquivo(
      armario, "manda o arquivo rag.js ai", "publico")) === null
    || !(await rag.textoInteiro(doc.id, "publico")));

  // Rotas da biblioteca: 401 sem chave, status com chave.
  const semChave = await fetch(base + "/biblioteca/status");
  confere("biblioteca status 401 sem chave",
    semChave.status === 401);
  const status = await fetch(base + "/biblioteca/status",
    { headers: { "x-onix-key": "chave-admin-de-teste" } });
  const situacao = await status.json();
  confere("biblioteca status conta pedacos",
    status.status === 200 && situacao.pedacos[1] >= 2 &&
    situacao.chaves === 0);

  // Organizar com Gemini falsa: vetor gravado no pedaco,
  // segredo cravado nao sai, descricao de imagem entra.
  process.env.GEMINI_API_KEY_1 = "chave-falsa-de-teste";
  const chamadas = [];
  const fetchReal = global.fetch;
  global.fetch = async (url, opcoes) => {
    chamadas.push(String(url));
    const corpo = JSON.parse(opcoes.body);
    if (String(url).includes("batchEmbedContents"))
      return { ok: true, status: 200, json: async () => ({
        embeddings: corpo.requests.map(() => ({
          values: Array(768).fill(0.1) })) }) };
    return { ok: true, status: 200, json: async () => ({
      candidates: [{ content: { parts: [{
        text: "diamante preto brilhando na mesa" }] } }] }) };
  };
  armario.imagens.push({ id: "img-rag", titulo: "foto",
    nivel: "so_pai", etiquetas: [],
    dados_base64: Buffer.from("foto-falsa").toString("base64") });
  await rag.organizar(armario);
  global.fetch = fetchReal;
  delete process.env.GEMINI_API_KEY_1;
  const comVetor = armario.pedacos.filter((p) => p.vetor);
  confere("organizar grava vetor nos pedacos",
    comVetor.length >= 2 && chamadas.length >= 1);
  confere("organizar descreve imagem",
    armario.imagens[0].descricao ===
      "diamante preto brilhando na mesa");

  console.log(passou + "/" + total);
  servidor.close();
  process.exit(passou === total ? 0 : 1);
});
