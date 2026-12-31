// Painel neon Biblioteca + marcador (pedido do pai,
// estilo da imagem de referencia): barra com %, cartoes
// de numeros grandes, dados reais, ids/funcoes intactos.
const fs = require("fs");
const path = require("path");
const tela = fs.readFileSync(path.join(__dirname, "..",
  "public", "index.html"), "utf8");
let ok = 0, total = 0;
function prova(nome, cond) {
  total++;
  if (cond) { ok++; console.log("ok -", nome); }
  else console.log("FALHOU -", nome);
}
prova("painel neon na biblioteca",
  tela.includes("Biblioteca da <span>Gemini</span>") &&
  tela.includes("Robô indexador"));
prova("cara dele pequena no painel",
  tela.includes('src="/cara-diamante-black.png"'));
prova("botoes continuam",
  tela.includes('onclick="varrerBiblioteca()"') &&
  tela.includes('onclick="organizarBiblioteca()"'));
prova("ids intactos",
  tela.includes('id="biblioteca-texto"') &&
  tela.includes('id="memoria-marcador"') &&
  tela.includes('id="memoria-barra"') &&
  tela.includes('id="memoria-texto"'));
prova("barra de progresso com % real",
  tela.includes("barra-neon") &&
  tela.includes("prontosPedacos/totalPedacos*100"));
prova("cartoes biblioteca com dados reais",
  tela.includes("d.arquivos") &&
  tela.includes("d.imagens[0]") &&
  tela.includes("d.videos[0]") &&
  tela.includes("geminiOk+'/2'"));
prova("estado grande varrendo/pausado/finalizado",
  tela.includes("Trabalhando...") &&
  tela.includes("Pausado no limite") &&
  tela.includes("Finalizado"));
prova("retomada e ultima atualizacao",
  tela.includes("Retomada automática") &&
  tela.includes("Última atualização"));
prova("marcador neon com cartoes",
  tela.includes("Marcador de <span>memória</span>") &&
  tela.includes('id="memoria-cartoes"'));
prova("cartoes marcador livros/docs/pedacos/midia",
  tela.includes("'Livros'") &&
  tela.includes("q('documentos')") &&
  tela.includes("q('pedacos')") &&
  tela.includes("q('imagens')") &&
  tela.includes("q('videos')"));
prova("polling e aba persistente intactos",
  tela.includes("setInterval(verBibliotecaAgora,2000)") &&
  tela.includes("aba-casa-onix"));
prova("detalhe tecnico escondido fechado",
  tela.includes("<details><summary") &&
  tela.includes("detalhes (modelo, chamadas, "));
prova("sem imagem pesada embutida",
  !tela.includes("data:image"));
console.log(ok + "/" + total);
process.exit(ok === total ? 0 : 1);
