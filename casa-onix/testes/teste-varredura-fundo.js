// Prova varredura em segundo plano (ordem do pai,
// 2026-12-30: "Nem saiu do lugar, outra demora, coloca
// pra processar em segundo plano"). Fila anda lote
// atras de lote ate acabar sem novo toque, pausa no
// 429 das duas chaves e retoma, nao revarre o feito.
// Gemini falsa, chaves falsas.
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste";
delete process.env.MONGODB_URI;
process.env.GEMINI_API_KEY_1 = "chave-falsa-um";
process.env.GEMINI_API_KEY_2 = "chave-falsa-dois";
delete process.env.GEMINI_API_KEY;
const fs = require("fs");
const path = require("path");
const { servidor, armario } = require("../server");
const rag = require("../lib/rag");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}

// Gemini falsa: no segundo lote, as DUAS chaves dao
// 429 uma vez; depois volta a responder vetor ok.
let lotesOk = 0, limitou = false;
const fetchOriginal = global.fetch;
global.fetch = async (url, opcoes = {}) => {
  const u = String(url);
  if (!u.includes("generativelanguage.googleapis.com"))
    return fetchOriginal(url, opcoes);
  const corpo = JSON.parse(opcoes.body || "{}");
  if (u.includes("batchEmbedContents")) {
    // Demora um pouco pra dar tempo de ler no meio.
    await new Promise((r) => setTimeout(r, 40));
    if (lotesOk >= 1 && !limitou) {
      if (opcoes.headers["x-goog-api-key"] ===
          "chave-falsa-dois") limitou = true;
      return { ok: false, status: 429, json: async () => ({
        error: { message: "quota" } }) };
    }
    lotesOk++;
    return { ok: true, status: 200, json: async () => ({
      embeddings: corpo.requests.map(() => ({
        values: Array(768).fill(0.01) })) }) };
  }
  return { ok: true, status: 200, json: async () => ({
    candidates: [{ content: { parts: [
      { text: "descricao falsa" }] } }] }) };
};

(async () => {
  // 45 pedacos = 3 lotes de 20/20/5, 1 imagem.
  const doc = armario.novoDocumentoArquivo({
    titulo: "Livro Fundo", fonte: "fundo.pdf",
    nivel: "so_pai", etiquetas: ["livro"],
    impressao_digital: "digital-fundo" });
  await armario.guardarPedacos(doc,
    Array.from({ length: 45 }, (_, i) =>
      "pedaco fundo " + i + " cavaleiro "));
  await armario.registrarDocumento(doc);
  armario.imagens = armario.imagens || [];
  armario.imagens.push({ id: "img-fundo", titulo: "foto",
    nivel: "so_pai", etiquetas: [],
    dados_base64: Buffer.from("foto").toString("base64") });

  // Um toque liga; nao espera na tela, anda sozinha.
  const ligou = rag.iniciarFundo(armario,
    { pausaLoteMs: 10, pausa429Ms: 60, pausaErroMs: 50 });
  confere("iniciarFundo volta na hora em segundo plano",
    ligou.segundo_plano === true);
  const deNovo = rag.iniciarFundo(armario,
    { pausaLoteMs: 10 });
  confere("ligar de novo nao duplica a fila",
    deNovo.rodando === true);
  // Duas leituras no meio: numero tem que subir.
  await new Promise((r) => setTimeout(r, 70));
  const leitura1 = await rag.situacao(armario);
  await rag.aguardarFundo();
  const leitura2 = await rag.situacao(armario);
  confere("duas leituras: prontos sobem, faltam descem",
    leitura2.pedacos[0] > leitura1.pedacos[0] &&
    leitura2.faltam.pedacos < leitura1.faltam.pedacos);
  confere("chamadas de hoje sobem entre leituras",
    (leitura2.cotas[0].chamadas_hoje +
      leitura2.cotas[1].chamadas_hoje) >=
    (leitura1.cotas[0].chamadas_hoje +
      leitura1.cotas[1].chamadas_hoje));

  const s = await rag.situacao(armario);
  confere("varreu todos os 45 sem novo toque",
    s.pedacos[0] >= 45 && s.faltam.pedacos === 0);
  confere("imagem descrita na fila de fundo",
    s.imagens[0] >= 1 && s.faltam.imagens === 0);
  confere("429 das duas pausou e retomou sozinha",
    limitou && s.varredura.estado_texto === "finalizado");
  confere("estado finalizado com modo segundo plano",
    s.fundo.estado_texto === "finalizado" &&
    s.varredura.modo === "segundo_plano" &&
    !s.varredura.rodando);
  confere("progresso persistido fora da memoria",
    Boolean(armario.biblioteca_varredura) &&
    armario.biblioteca_varredura.estado_texto ===
      "finalizado" &&
    armario.biblioteca_varredura.fim);
  confere("lotes contados (3 de pedacos)",
    s.varredura.lotes >= 3 &&
    s.varredura.pedacos_varridos >= 45);

  // Ligar de novo com tudo feito: nao revarre nada.
  const chamadasAntes = lotesOk;
  const outra = await rag.varrer(armario,
    { pausaLoteMs: 1, pausa429Ms: 10 });
  confere("segunda varredura nao revarre o feito",
    outra.varredura.pedacos_varridos === 0 &&
    lotesOk === chamadasAntes);

  const tela = fs.readFileSync(path.join(__dirname,
    "..", "public", "index.html"), "utf8");
  confere("tela mostra estado do segundo plano",
    tela.includes("Segundo plano: varrendo sozinha") &&
    tela.includes("pausado por limite da Gemini") &&
    tela.includes("pode fechar a tela"));
  confere("tela conta ao vivo a cada 2s sem teto",
    tela.includes("setInterval(verBibliotecaAgora,2000)") &&
    tela.includes("cache:'no-store'") &&
    tela.includes("contando ao vivo") &&
    !tela.includes("i<90"));
  confere("abrir tela/aba no meio ja entra contando",
    tela.includes("acompanharBiblioteca();") &&
    tela.includes("nome==='arquivo'"));
  confere("status carrega sozinho, sem Toque para ver",
    !tela.includes("Toque para ver") &&
    tela.includes("Carregando andamento da biblioteca") &&
    tela.includes("Sem chave salva neste aparelho"));
  confere("aba persiste ao atualizar a pagina",
    tela.includes("localStorage.setItem('aba-casa-onix'") &&
    tela.includes("localStorage.getItem('aba-casa-onix')") &&
    tela.includes("abasValidas.includes(abaSalva)"));

  // Rota de status: numero fresco, sem cache.
  await new Promise((r) => servidor.listen(0, r));
  const base = "http://127.0.0.1:" +
    servidor.address().port;
  const resp = await fetch(base + "/biblioteca/status",
    { headers: { "x-onix-key": "chave-admin-de-teste" } });
  const dados = await resp.json();
  confere("status sem cache e com numero atual",
    resp.status === 200 &&
    /no-store/.test(resp.headers.get("cache-control") || "") &&
    dados.pedacos[0] >= 45 && dados.fundo);
  servidor.close();

  console.log(passou + "/" + total);
  process.exit(passou === total ? 0 : 1);
})().catch((erro) => {
  console.log("FALHOU excecao", erro.message);
  process.exit(1);
});
