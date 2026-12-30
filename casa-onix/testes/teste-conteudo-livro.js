// Prova do conteudo de livro (reclamacao do pai,
// 2026-12-30: "nao pega nada que pedir la, nem a
// primeira pagina"). Causa: a busca antiga pontuava
// palavra do titulo igual pra todo pedaco e palavra
// generica ("final", "primeira", "manda") mandava no
// resultado. Agora o bibliotecario identifica o
// livro, entende a intencao (inicio/fim/resumo/
// trecho/tema) e leva os pedacos certos pro cerebro
// no contexto_onix, no chat e no WhatsApp.
const http = require("http");
const { Armario } = require("../lib/armario");
const bibliotecario = require("../lib/bibliotecario");
const chat = require("../lib/chat");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}
function textoLivro(marcas) {
  // ~30 pedacos de 2000: comeco, meio e fim marcados.
  const partes = [];
  for (let i = 0; i < 30; i++)
    partes.push(("pedaco " + i + " " +
      (marcas[i] || "texto comum da historia ") )
      .repeat(60).slice(0, 2000));
  return partes.join("");
}

const recebidos = [];
const casaFalsa = http.createServer((req, res) => {
  res.writeHead(200, { "content-type": "application/json" });
  if (req.url.includes("/documentos")) {
    if (!req.url.includes("nivel=so_pai"))
      return res.end(JSON.stringify({ ok: true, documentos: [] }));
    return res.end(JSON.stringify({ ok: true, documentos: [
      { titulo: "Odisseia Homero", formato: "epub", nivel: "so_pai" },
      { titulo: "Orgulho e Preconceito Jane Austen",
        formato: "epub", nivel: "so_pai" },
      { titulo: "Drácula Bram Stoker", formato: "pdf",
        nivel: "so_pai" },
    ] }));
  }
  let corpo = "";
  req.on("data", (d) => { corpo += d; });
  req.on("end", () => {
    recebidos.push(JSON.parse(corpo || "{}"));
    res.end(JSON.stringify({ ok: true,
      resposta: "resposta usando os trechos, pai",
      cerebro: "falso", pedacos_usados: [] }));
  });
});

casaFalsa.listen(0, async () => {
  process.env.CASA_TURQUESA_URL =
    "http://127.0.0.1:" + casaFalsa.address().port;
  process.env.DIAMANTE_BLACK_KEY = "chave-filha-de-teste";
  const armario = new Armario();
  const livros = [
    ["Crime e Castigo Fiodor Dostoievski",
      { 0: "Raskolnikov estudante pobre ", 15: "Raskolnikov Raskolnikov culpa ",
        29: "final Siberia redencao Sonia " }],
    ["O Pequeno Pr Ncipe Autor Antoine de Saint Exup Ry",
      { 0: "desenha-me um carneiro primeira pagina ",
        20: "raposa raposa cativar essencial invisivel ",
        29: "final serpente deserto estrela " }],
    ["Sonho de Uma Noite de Verao William Shakespeare",
      { 0: "Atenas Teseu Hipolita ", 29: "final casamento fadas " }],
    ["O Engenhoso Fidalgo Dom Quixote de La Mancha Miguel de Cervantes",
      { 0: "lugar da Mancha fidalgo lanca ",
        10: "Sancho Panca Sancho escudeiro ilha ",
        29: "final Alonso Quijano morre " }],
  ];
  for (const [titulo, marcas] of livros)
    await armario.alimentar({ titulo, texto: textoLivro(marcas),
      fonte: titulo + ".pdf", nivel: "so_pai",
      etiquetas: ["livro"] });

  // 1) Primeira pagina: pedaco de ordem menor, nao o 3/17.
  let busca = await bibliotecario.buscarTrechosLivro(
    armario, "me manda a primeira pagina do Pequeno Principe",
    "so_pai", 6);
  confere("primeira pagina pega o comeco do Pequeno Principe",
    busca.intencao === "inicio" && busca.trechos.length &&
    busca.trechos[0].ordem === 0 &&
    /carneiro/.test(busca.trechos[0].trecho));

  // 2) Final: pedacos de ordem maior.
  busca = await bibliotecario.buscarTrechosLivro(
    armario, "qual e o final do Crime e Castigo?", "so_pai", 6);
  confere("final pega o fim do Crime, nao o meio",
    busca.intencao === "fim" &&
    busca.trechos[busca.trechos.length - 1].ordem === 29 &&
    /Siberia/.test(busca.trechos.map((t) => t.trecho).join(" ")));

  // 3) Personagem: frequencia no texto manda.
  busca = await bibliotecario.buscarTrechosLivro(
    armario, "quem e Raskolnikov?", "so_pai", 6);
  confere("Raskolnikov acha Crime pelo personagem",
    /Crime/.test(busca.livro || "") &&
    busca.trechos.some((t) => /Raskolnikov/.test(t.trecho)));
  busca = await bibliotecario.buscarTrechosLivro(
    armario, "quem e o Sancho Panca?", "so_pai", 6);
  confere("Sancho acha Dom Quixote pelo personagem",
    /Quixote/.test(busca.livro || "") &&
    busca.trechos.some((t) => /Sancho/.test(t.trecho)));

  // 4) Tema dentro do livro certo (raposa).
  busca = await bibliotecario.buscarTrechosLivro(
    armario, "o que o Pequeno Principe fala da raposa?",
    "so_pai", 6);
  confere("raposa traz o trecho da raposa",
    busca.trechos.some((t) => /cativar/.test(t.trecho)));

  // 5) Resumo amostra comeco+meio+fim.
  busca = await bibliotecario.buscarTrechosLivro(
    armario, "resume o Crime e Castigo pra mim", "so_pai", 6);
  const ordens = busca.trechos.map((t) => t.ordem);
  confere("resumo amostra comeco meio e fim",
    busca.intencao === "resumo" &&
    Math.min(...ordens) <= 1 && Math.max(...ordens) >= 28);

  // 6) Livro so na Turquesa: origem certa, sem trecho fingido.
  busca = await bibliotecario.buscarTrechosLivro(
    armario, "qual e o final do Dracula?", "so_pai", 6);
  confere("Dracula e da Turquesa, sem trecho inventado daqui",
    /Drácula|Dracula/.test(busca.livro || "") &&
    busca.origens.includes("Casa") && !busca.trechos.length);

  // 7) Chat: trechos certos chegam no contexto_onix.
  recebidos.length = 0;
  let r = await chat.responderChat(armario,
    "me manda a primeira pagina do Pequeno Principe", "so_pai");
  const ctx = (recebidos[0] || {}).contexto_onix || [];
  confere("chat leva trecho do comeco pro cerebro",
    r.cerebro_ligado && ctx.length &&
    ctx[0].ordem === 0 && /carneiro/.test(ctx[0].trecho) &&
    /USANDO esses trechos/.test(recebidos[0].mensagem));

  // 8) WhatsApp: mesmo caminho, caminho conteudo_livro.
  recebidos.length = 0;
  r = await chat.responderWhatsAppRapido(armario,
    "qual e o final do Pequeno Principe?", "so_pai",
    { canal: "whatsapp", onde: "privado" });
  const ctxW = (recebidos[0] || {}).contexto_onix || [];
  confere("whatsapp leva trecho do final pro cerebro",
    r.tempos.caminho === "conteudo_livro" && ctxW.length &&
    ctxW[ctxW.length - 1].ordem === 29);

  // 9) Contagem/genero nao sao roubados pelo conteudo.
  confere("contagem nao vira conteudo",
    !bibliotecario.ehPerguntaConteudo("quantos livros vc tem?"));
  confere("genero nao vira conteudo",
    !bibliotecario.ehPerguntaConteudo(
      "qual livro de comedia vc tem ai?"));

  console.log("\n" + passou + "/" + total);
  casaFalsa.close();
  process.exit(passou === total ? 0 : 1);
});
