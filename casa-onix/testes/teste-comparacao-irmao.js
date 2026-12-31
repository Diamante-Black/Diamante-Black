// Prova do que veio do codigo do irmao (2026-12-30,
// ordem do pai: compara e sobe se for melhor): codigo
// nao conta como livro, mais extensoes de codigo,
// descricao buscavel em foto/video e baixar arquivo
// inteiro montado dos pedacos respeitando nivel.
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste";
delete process.env.MONGODB_URI;
const { servidor, armario } = require("../server");
const bibliotecario = require("../lib/bibliotecario");
const arquivo = require("../lib/arquivo");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}

servidor.listen(0, async () => {
  const base = "http://127.0.0.1:" + servidor.address().port;
  confere("codigo grande nao e livro",
    bibliotecario.ehLivro({ fonte: "server.js",
      quantidade_pedacos: 50 }) === false &&
    bibliotecario.ehLivro({ fonte: "livro.pdf",
      quantidade_pedacos: 50 }) === true);
  confere("extensoes novas de codigo aceitas",
    [".jsx", ".tsx", ".kt", ".go", ".rs"].every(
      (e) => arquivo.CODIGO_EXT.includes(e)));

  const doc = armario.novoDocumentoArquivo({
    titulo: "codigo do pai", fonte: "teste.js",
    nivel: "so_pai", etiquetas: ["codigo"],
    impressao_digital: "digital-de-teste" });
  await armario.guardarPedacos(doc,
    ["primeira parte ", "segunda parte"]);
  await armario.registrarDocumento(doc);

  const semChave = await fetch(
    base + "/arquivo/baixar/" + doc.id);
  confere("baixar inteiro 401 sem chave",
    semChave.status === 401);
  const baixado = await fetch(
    base + "/arquivo/baixar/" + doc.id,
    { headers: { "x-onix-key": "chave-admin-de-teste" } });
  confere("baixar inteiro montado dos pedacos na ordem",
    baixado.status === 200 &&
    (await baixado.text()) ===
      "primeira parte segunda parte");
  const nivelBaixo = await armario.textoInteiro(
    doc.id, "publico");
  confere("nivel que nao alcanca nao baixa",
    nivelBaixo === null);

  armario.imagens.push({ id: "img-teste", titulo: "foto",
    nivel: "so_pai", etiquetas: [],
    descricao: "diamante preto brilhando" });
  const imagem = await armario.buscarImagem(
    "diamante brilhando", "so_pai");
  confere("descricao da imagem entra na busca",
    imagem && imagem.id === "img-teste");
  armario.videos = armario.videos || [];
  armario.videos.push({ id: "vid-teste", titulo: "video",
    nivel: "so_pai", etiquetas: [],
    descricao: "rei do pedaco falando" });
  const video = await armario.buscarVideo(
    "rei pedaco", "so_pai");
  confere("descricao do video entra na busca",
    video && video.id === "vid-teste");

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  process.exit(passou === total ? 0 : 1);
});
