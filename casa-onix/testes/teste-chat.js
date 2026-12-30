// Prova local do item 3: chat de teste, sem Mongo e sem cerebro.
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste";
process.env.LIGACAO_TURQUESA_KEY = "chave-ligacao-de-teste";
delete process.env.CASA_TURQUESA_URL;
delete process.env.DIAMANTE_BLACK_KEY;
const { servidor, armario } = require("../server");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}

servidor.listen(0, async () => {
  const base = "http://127.0.0.1:" + servidor.address().port;
  const admin = { "content-type": "application/json", "x-onix-key": "chave-admin-de-teste" };
  const ligacao = { "content-type": "application/json", "x-onix-key": "chave-ligacao-de-teste" };
  const post = (rota, cab, corpo) => fetch(base + rota, {
    method: "POST", headers: cab, body: JSON.stringify(corpo),
  }).then(async (r) => ({ status: r.status, corpo: await r.json() }));

  const semChave = await post("/chat", { "content-type": "application/json" },
    { pergunta: "quantos livros voce tem?" });
  confere("chat sem chave responde 401", semChave.status === 401);

  // Livro grande: frase unica no comeco, mais de 200 pedacos depois.
  const comeco = "O farol violeta de Raskolnikov acendeu na primeira pagina. ";
  const resto = "palavra comum do livro grande repetida sem parar. ".repeat(14000);
  const livro = await post("/alimentar", admin, {
    titulo: "crime-e-castigo-fiodor-dostoievski.pdf",
    fonte: "crime-e-castigo-fiodor-dostoievski.pdf",
    texto: comeco + resto, nivel: "so_pai",
  });
  confere("livro grande guardado com mais de 200 pedacos",
    livro.corpo.documento.quantidade_pedacos > 200);

  await post("/alimentar", admin, {
    titulo: "dracula.pdf", fonte: "dracula.pdf", nivel: "familia",
    texto: "O conde chegou ao castelo durante a noite.",
  });
  await post("/alimentar", admin, {
    titulo: "Teste do Louro", nivel: "so_pai",
    texto: "Louro e o papagaio verde do oficial.",
  });

  const contagem = await post("/chat", admin,
    { pergunta: "quantos livros voce tem?" });
  confere("contagem de livros certa, com nomes, sem contar texto solto",
    contagem.corpo.total_armario_onix === 2 &&
    contagem.corpo.resposta.includes("Crime e Castigo") &&
    contagem.corpo.resposta.includes("Dracula") &&
    !contagem.corpo.resposta.includes("Louro"));

  const comecoAchado = await post("/chat", admin,
    { pergunta: "onde acendeu o farol violeta?" });
  confere("chat acha trecho do comeco, alem dos ultimos 200 pedacos",
    comecoAchado.corpo.resposta.includes("farol violeta") &&
    comecoAchado.corpo.pedacos_usados > 0 &&
    comecoAchado.corpo.documentos_usados
      .includes("crime-e-castigo-fiodor-dostoievski.pdf"));

  confere("sem cerebro ligado devolve trechos com aviso honesto",
    comecoAchado.corpo.cerebro_ligado === false &&
    comecoAchado.corpo.resposta.includes("Ainda sem cérebro ligado aqui") &&
    comecoAchado.corpo.resposta.includes("trechos do armário"));

  const semResposta = await post("/chat", admin,
    { pergunta: "qual o nome do foguete roxo de marte?" });
  confere("pergunta sem resposta admite que nao achou",
    semResposta.corpo.pedacos_usados === 0 &&
    semResposta.corpo.resposta.includes("Não achei"));

  const ligacaoBusca = await post("/chat", ligacao,
    { pergunta: "onde acendeu o farol violeta?", nivel: "so_pai" });
  // Item 4 (decisao do pai 2026-12-30): ligacao so_pai pega tudo.
  confere("ligacao pedindo so_pai puxa livro so-pai no chat",
    ligacaoBusca.corpo.pedacos_usados > 0 &&
    ligacaoBusca.corpo.resposta.includes("farol violeta"));

  const ligacaoConta = await post("/chat", ligacao,
    { pergunta: "quantos livros voce tem?", nivel: "so_pai" });
  confere("ligacao so_pai conta todos os livros (so_pai+familia)",
    ligacaoConta.corpo.total_armario_onix === 2 &&
    ligacaoConta.corpo.resposta.includes("Crime"));

  const capa = await armario.guardarImagem({
    titulo: "crime-e-castigo pagina 1", origem: "pdf", pagina: 1,
    documento_titulo: "crime-e-castigo-fiodor-dostoievski.pdf",
    nivel: "so_pai", tamanho_antes: 778000, tamanho_depois: 193704,
    impressao_digital: "capa-teste-chat", dados: Buffer.from([255, 216, 255]),
  });
  const pedidoCapa = await post("/chat", admin,
    { pergunta: "mostra a capa do crime e castigo" });
  confere("pedido de capa devolve referencia da imagem guardada",
    pedidoCapa.corpo.imagem &&
    pedidoCapa.corpo.imagem.id === capa.imagem.id &&
    pedidoCapa.corpo.imagem.pagina === 1);

  const capaLigacao = await post("/chat", ligacao,
    { pergunta: "mostra a capa do crime e castigo", nivel: "so_pai" });
  confere("ligacao pedindo so_pai puxa capa so-pai",
    capaLigacao.corpo.imagem &&
    capaLigacao.corpo.imagem.id === capa.imagem.id);

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  process.exit(passou === total ? 0 : 1);
});
