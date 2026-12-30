// Prova do titulo/etiquetas automaticos (2026-12-30, ordem
// do pai): escolher arquivo preenche sozinho, nome limpo sem
// codigo estranho, editavel e sem sobrescrever o manual.
const fs = require("fs");
const path = require("path");
let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}
const tela = fs.readFileSync(
  path.join(__dirname, "..", "public", "index.html"), "utf8");
confere("campo arquivo chama o automatico ao escolher",
  tela.includes('id="arquivo"') &&
  tela.includes('onchange="escolherArquivo()"'));
const inicio = tela.indexOf("function limparNomeArquivo");
const fim = tela.indexOf("async function enviarArquivo");
confere("funcoes do automatico na tela", inicio > 0 && fim > inicio);
const codigo = tela.slice(inicio, fim);
const { limparNomeArquivo, etiquetasSugeridasArquivo,
  preencherAutomaticoArquivo } = new Function(codigo +
  ";return {limparNomeArquivo,etiquetasSugeridasArquivo," +
  "preencherAutomaticoArquivo};")();

confere("limpa hifen, extensao e codigo do fim",
  limparNomeArquivo(
    "o-engenhoso-fidalgo-dom-quixote-de-la-mancha-miguel-de-cervantes_135_3e7r.pdf") ===
    "O engenhoso fidalgo dom quixote de la mancha miguel de cervantes");
confere("limpa numero da frente e codigo",
  limparNomeArquivo(
    "25.-O-Pequeno-Principe-autor-Antoine-de-Saint-Exupery_134_ljfw.pdf") ===
    "O Pequeno Principe autor Antoine de Saint Exupery");
confere("underline vira espaco",
  limparNomeArquivo("foto_do_pai.jpg") === "Foto do pai");
confere("pdf sugere livro e documento",
  etiquetasSugeridasArquivo("dom-quixote.pdf", "application/pdf")
    .join(",") === "livro,documento,dom,quixote");
confere("imagem sugere imagem",
  etiquetasSugeridasArquivo("foto-pai.png", "image/png")[0] === "imagem");
confere("video sugere video",
  etiquetasSugeridasArquivo("rei-do-pedaco.mp4", "video/mp4")[0] === "video");
confere("txt sugere texto e zip sugere arquivo",
  etiquetasSugeridasArquivo("notas.txt", "")[0] === "texto" &&
  etiquetasSugeridasArquivo("pacote.zip", "")[0] === "arquivo");

function campo(valor) { return { value: valor || "", dataset: {} }; }
let titulo = campo(), etiquetas = campo();
preencherAutomaticoArquivo(
  [{ name: "dom-quixote.pdf", type: "application/pdf" }],
  titulo, etiquetas);
confere("preenche titulo e etiquetas sozinho",
  titulo.value === "Dom quixote" &&
  etiquetas.value === "livro, documento, dom, quixote");
preencherAutomaticoArquivo(
  [{ name: "pequeno-principe.pdf", type: "application/pdf" }],
  titulo, etiquetas);
confere("trocar de arquivo atualiza o automatico",
  titulo.value === "Pequeno principe");
titulo.value = "Titulo que o pai digitou";
etiquetas.value = "minhas etiquetas";
preencherAutomaticoArquivo(
  [{ name: "outro-livro.pdf", type: "application/pdf" }],
  titulo, etiquetas);
confere("nao sobrescreve o que o pai digitou",
  titulo.value === "Titulo que o pai digitou" &&
  etiquetas.value === "minhas etiquetas");
titulo = campo("Ja tinha titulo"); etiquetas = campo();
preencherAutomaticoArquivo(
  [{ name: "foto-pai.jpg", type: "image/jpeg" }], titulo, etiquetas);
confere("manual antes de escolher fica, etiqueta vazia preenche",
  titulo.value === "Ja tinha titulo" &&
  etiquetas.value.startsWith("imagem"));
titulo = campo(); etiquetas = campo();
preencherAutomaticoArquivo(
  [{ name: "livro-um.pdf", type: "" },
   { name: "livro-dois.pdf", type: "" },
   { name: "livro-tres.pdf", type: "" }], titulo, etiquetas);
confere("varios arquivos: primeiro mais contagem honesta",
  titulo.value === "Livro um (+2 arquivos)");
console.log("\n" + passou + "/" + total);
process.exit(passou === total ? 0 : 1);
