// Ponte RAG de verdade (2026-12-30): PDF real do pai
// entra com pagina marcada em cada pedaco; pedido de
// pagina/trecho/pagina toda do jeito dele entrega o
// pedaco certo sem cerebro; pagina que nao existe e
// honesto com total; livro antigo sem marca nao finge.
// Bibliotecario Gemini sem variavel = honesto sem chave
// (valor de chave nunca entra em teste/codigo).
const fs = require("fs");
const path = require("path");
const { Armario } = require("../lib/armario");
const arquivo = require("../lib/arquivo");
const bibliotecario = require("../lib/bibliotecario");
const chat = require("../lib/chat");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}
const arquivosPai = path.join(__dirname,
  "..", "..", "..", "user", "files");

(async () => {
  delete process.env.CASA_TURQUESA_URL;
  delete process.env.DIAMANTE_BLACK_KEY;
  delete process.env.GEMINI_API_KEY;
  const armario = new Armario();
  const livros = [
    ["25.-O-Pequeno-Pr-ncipe-autor-Antoine-de-Saint-Exup-ry_134_ljfw.pdf",
      "O Pequeno Príncipe Antoine de Saint-Exupéry"],
    ["o-engenhoso-fidalgo-dom-quixote-de-la-mancha-miguel-de-cervantes_135_3e7r.pdf",
      "Dom Quixote Miguel de Cervantes"],
    ["sonho-de-uma-noite-de-verao-william-shakespeare_143_4rom.pdf",
      "Sonho de Uma Noite de Verão William Shakespeare"],
  ];
  for (const [nome, titulo] of livros) {
    const caminho = path.join(arquivosPai, nome);
    if (!fs.existsSync(caminho)) {
      console.log("FALHOU PDF real ausente:", nome);
      process.exit(1);
    }
    const r = await arquivo.processarPdf(
      armario, caminho, nome,
      { titulo, etiquetas: ["livro"] });
    confere(titulo + " entrou com paginas marcadas",
      r.entrou.length && /paginas marcadas/
        .test(r.entrou[0].recado || ""));
  }
  const docs = await armario.documentosPorNivel("so_pai");
  const pequeno = docs.find((d) =>
    /Pequeno/.test(d.titulo));
  confere("ficha do Pequeno Principe: 70 paginas marcadas",
    pequeno && pequeno.total_paginas === 70 &&
    pequeno.paginas_marcadas === true);

  // Pagina 5 e 50 certas, conferidas contra o PDF real.
  let r = await chat.responderChat(armario,
    "Mim manda o treixo da página 5 do pequeno príncipe do livro",
    "so_pai");
  confere("pagina 5 do Pequeno Principe e a de verdade",
    /jibóias abertas/.test(r.resposta) &&
    /página 5 de 70/.test(r.resposta) &&
    r.origem_resposta === "pagina_bibliotecario");
  r = await chat.responderWhatsAppRapido(armario,
    "Mim manda então da página 50 um treixo da página do pequeno princip5",
    "so_pai", { canal: "whatsapp", onde: "privado" });
  confere("pagina 50 no WhatsApp e a das rosas",
    /Somos rosas/.test(r.resposta) &&
    /página 50 de 70/.test(r.resposta));
  r = await chat.responderChat(armario,
    "Mim fale um texto da página 250 qualquer um do pequeno príncipe",
    "so_pai");
  confere("pagina 250 honesto com total 70",
    /tem 70 páginas/.test(r.resposta) &&
    /não existe/.test(r.resposta));
  r = await chat.responderChat(armario,
    "Quero da página 87 um treixo pequeno de 3 linhas do livro pequeno príncipe",
    "so_pai");
  confere("pagina 87 honesto, sem inventar trecho",
    /tem 70 páginas/.test(r.resposta));

  // Qualquer livro pagina 5: trecho com nome do livro,
  // pagina certa (Quijana e pagina 5 do Dom Quixote;
  // qualquer um dos tres serve, com nome e pagina 5).
  r = await chat.responderChat(armario,
    "Procurar em qualquer livro seu aí na página 5 onde puder mim mande um pedaço do trecho junto com o nome do livro",
    "so_pai");
  confere("qualquer livro pagina 5 vem com nome e pagina",
    /página 5/.test(r.resposta) &&
    r.origem_resposta === "pagina_bibliotecario" &&
    r.pedacos_usados > 0);
  r = await chat.responderChat(armario,
    "manda a página 5 toda do Dom Quixote", "so_pai");
  confere("pagina 5 toda do Dom Quixote e a do Quijana",
    /Quijana/.test(r.resposta) &&
    /livros de cavalaria/.test(r.resposta) &&
    r.resposta.length > 900);
  r = await chat.responderChat(armario,
    "manda um trecho da página 5 do Sonho de Uma Noite de Verão",
    "so_pai");
  confere("pagina 5 do Sonho e a dos personagens",
    /TESEU/.test(r.resposta));

  // Nome no meio do livro: busca de conteudo acha.
  const busca = await bibliotecario.buscarTrechosLivro(
    armario, "o que o Pequeno Principe fala da raposa?",
    "so_pai", 5);
  confere("raposa acha trecho real com 3-5 pedacos",
    busca.trechos.length >= 1 && busca.trechos.length <= 5 &&
    busca.trechos.some((t) => /raposa/i.test(t.trecho)));

  // Livro antigo sem pagina marcada nao finge.
  const velho = new Armario();
  await velho.alimentar({ titulo: "Dom Quixote antigo",
    texto: "texto sem pagina marcada ".repeat(300),
    fonte: "dom.pdf", nivel: "so_pai",
    etiquetas: ["livro"] });
  r = await bibliotecario.responderPagina(velho,
    "manda a página 5 do Dom Quixote", "so_pai");
  confere("livro antigo sem marca: honesto + reenviar",
    /antes da marca de página/.test(r.resposta) &&
    /Reenvia o PDF/.test(r.resposta));

  // Reenvio do mesmo PDF marca as paginas sem duplicar.
  const caminhoPequeno = path.join(arquivosPai, livros[0][0]);
  const antes = (await armario.documentosPorNivel("so_pai"))
    .length;
  const reenvio = await arquivo.processarPdf(
    armario, caminhoPequeno, livros[0][0],
    { titulo: livros[0][1], etiquetas: ["livro"] });
  const depois = (await armario.documentosPorNivel("so_pai"))
    .length;
  confere("reenvio reconhece duplicado com paginas",
    antes === depois &&
    /duplicado reconhecido/.test(
      reenvio.entrou[0].recado || ""));

  // Bibliotecario Gemini sem variavel: honesto.
  const teste = await bibliotecario
    .testarBibliotecarioGemini();
  confere("Gemini sem variavel diz sem chave",
    teste.ok === false && teste.sem_chave === true);

  console.log("\n" + passou + "/" + total);
  process.exit(passou === total ? 0 : 1);
})().catch((erro) => {
  console.error("ERRO", erro);
  process.exit(1);
});
