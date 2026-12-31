// Prova varredura + cotas + pagina conferida
// (ordem do pai, 2026-12-30): botao varre em lotes sem
// duplicar, cotas mostram contador nosso por chave com
// ultimo 429, e pagina 5 nunca entrega imagem da 1543
// nem legenda inventada. Gemini falsa, chaves falsas.
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste";
delete process.env.MONGODB_URI;
process.env.GEMINI_API_KEY_1 = "chave-falsa-um";
process.env.GEMINI_API_KEY_2 = "chave-falsa-dois";
delete process.env.GEMINI_API_KEY;
const { servidor, armario } = require("../server");
const rag = require("../lib/rag");
const chat = require("../lib/chat");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}

// Gemini falsa: vetor ok; segunda chave da 429 uma vez
// no texto pra provar contador/ultimo_429.
let chamadasFalsas = 0;
const fetchOriginal = global.fetch;
global.fetch = async (url, opcoes = {}) => {
  const u = String(url);
  if (!u.includes("generativelanguage.googleapis.com"))
    return fetchOriginal(url, opcoes);
  chamadasFalsas++;
  const chave = opcoes.headers["x-goog-api-key"];
  if (u.includes("batchEmbedContents")) {
    const corpo = JSON.parse(opcoes.body);
    return { ok: true, status: 200, json: async () => ({
      embeddings: corpo.requests.map(() => ({
        values: Array(768).fill(0.01) })) }) };
  }
  if (chave === "chave-falsa-dois" && chamadasFalsas < 99 &&
      !global.__segundaJaLimitou) {
    global.__segundaJaLimitou = true;
    return { ok: false, status: 429, json: async () => ({
      error: { message: "quota" } }) };
  }
  return { ok: true, status: 200, json: async () => ({
    candidates: [{ content: { parts: [
      { text: "descricao falsa da midia" }] } }] }) };
};

servidor.listen(0, async () => {
  const base = "http://127.0.0.1:" + servidor.address().port;
  const admin = { headers: { "x-onix-key": "chave-admin-de-teste" } };

  // Armario de teste: 25 pedacos sem vetor, 1 imagem
  // pagina 1543 sem descricao, 1 video sem descricao.
  const doc = armario.novoDocumentoArquivo({
    titulo: "Dom Quixote", fonte: "dom-quixote.pdf",
    nivel: "so_pai", etiquetas: ["livro"],
    impressao_digital: "digital-quixote" });
  await armario.guardarPedacos(doc,
    Array.from({ length: 25 }, (_, i) =>
      "pedaco " + i + " do quixote cavaleiro "));
  await armario.registrarDocumento(doc);
  armario.imagens = armario.imagens || [];
  armario.imagens.push({ id: "img-1543", titulo: "Dom Quixote",
    documento_titulo: "Dom Quixote", pagina: 1543,
    nivel: "so_pai", etiquetas: ["livro"],
    dados_base64: Buffer.from("foto").toString("base64") });
  armario.videos = armario.videos || [];
  armario.videos.push({ id: "vid-1", titulo: "video teste",
    nivel: "so_pai", etiquetas: [],
    dados_base64: Buffer.from("video").toString("base64") });

  // Pagina errada nao volta como imagem.
  const imgErrada = await armario.buscarImagem(
    "manda a pagina 5 do dom quixote", "so_pai");
  confere("pagina 5 nao entrega imagem da 1543",
    !imgErrada || Number(imgErrada.pagina) === 5);
  const imgCerta = await armario.buscarImagem(
    "manda a pagina 1543 do dom quixote", "so_pai");
  confere("pagina 1543 entrega a imagem dela",
    imgCerta && Number(imgCerta.pagina) === 1543);

  // Chat/zap: pedido pagina 5 sem marca = honesto,
  // sem imagem e sem legenda inventada.
  const rPagina = await chat.responderWhatsAppRapido(
    armario, "manda a pagina 5 do dom quixote ai",
    "so_pai", { canal: "whatsapp", onde: "privado" });
  confere("zap pagina 5 sem marca nao inventa",
    rPagina && !rPagina.imagem &&
    /não vou fingir|não sei a página|procurei|não achei/i
      .test(rPagina.resposta));

  // Rotas: 401 sem chave.
  const semChave = await fetch(base + "/biblioteca/varrer",
    { method: "POST" });
  confere("varrer 401 sem chave", semChave.status === 401);

  // Varredura pelo botao (rota), espera terminar.
  const inicio = await fetch(base + "/biblioteca/varrer",
    { method: "POST", ...admin });
  confere("varrer responde com chave", inicio.status === 200);
  let situacao = await inicio.json();
  for (let i = 0; i < 400 &&
      situacao.varredura && situacao.varredura.rodando; i++) {
    await new Promise((r) => setTimeout(r, 250));
    situacao = await (await fetch(
      base + "/biblioteca/status", admin)).json();
  }
  confere("varredura terminou", !situacao.varredura.rodando);
  confere("pedacos vetorizados na varredura",
    situacao.pedacos[0] >= 25 && situacao.faltam.pedacos === 0);
  confere("imagem e video descritos",
    situacao.imagens[0] >= 1 && situacao.videos[0] >= 1);
  confere("cotas das duas chaves presentes",
    Array.isArray(situacao.cotas) &&
    situacao.cotas.length === 2 &&
    situacao.cotas[0].tem_chave &&
    situacao.cotas[1].tem_chave);
  confere("contador nosso contou chamadas hoje",
    situacao.cotas[0].chamadas_hoje >= 1);
  confere("cota do Google dita honesta",
    /nao mostra a cota/.test(situacao.cota_google || ""));
  confere("estado das Gemini junto do status",
    Array.isArray(situacao.gemini_estado));

  // Segunda varredura nao duplica: nada novo pra varrer.
  const deNovo = await rag.varrer(armario);
  confere("varrer de novo nao duplica",
    deNovo.varredura.pedacos_varridos === 0 &&
    deNovo.varredura.midias_varridas === 0);

  // 429 contado: forca chamada que limita na segunda.
  global.__segundaJaLimitou = false;
  chamadasFalsas = 0;
  // Primeira chave ok na descricao; pra segunda limitar,
  // chama registrarUso direto do caminho de erro 429.
  await rag.registrarUso(armario, 1, "gemini-flash-latest", 429);
  const depois = await rag.situacao(armario);
  confere("ultimo 429 guardado com hora",
    Boolean(depois.cotas[1].ultimo_429) &&
    depois.cotas[1].erros_hoje >= 1);

  // Tela tem botao e cotas.
  const tela = await (await fetch(base + "/")).text();
  confere("tela tem botao Varrer biblioteca",
    tela.includes("Varrer biblioteca"));
  confere("quantidade de arquivos na situacao",
    situacao.arquivos >= 1);
  confere("progresso persistido fora da memoria",
    Boolean(armario.biblioteca_varredura) &&
    armario.biblioteca_varredura.fim);
  confere("tela mostra arquivos e progresso ao vivo",
    tela.includes("Arquivos lá dentro") &&
    tela.includes("Varrendo agora"));
  confere("tela mostra cotas",
    tela.includes("Cotas das Gemini") &&
    tela.includes("chamadas nossas hoje"));

  console.log(passou + "/" + total);
  servidor.close();
  process.exit(passou === total ? 0 : 1);
});
