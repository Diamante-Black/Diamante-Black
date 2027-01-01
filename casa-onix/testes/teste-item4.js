// Prova do item 4, decisao do pai em 2026-12-30:
// "Abre tudo pai familia e publico ele tem que pegar em tudo!"
// Ligacao da Casa vale no nivel que mandar, inclusive so_pai.
// Sem nivel ou invalido: familia. Sem chave: 401.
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
  const semChave = { "content-type": "application/json" };
  const post = (rota, cab, corpo) => fetch(base + rota, {
    method: "POST", headers: cab, body: JSON.stringify(corpo),
  }).then(async (r) => ({ status: r.status, corpo: await r.json() }));
  const get = (rota, cab) => fetch(base + rota, { headers: cab })
    .then(async (r) => ({ status: r.status, corpo: await r.json() }));

  await post("/alimentar", admin, {
    titulo: "crime.pdf", fonte: "crime.pdf", nivel: "so_pai",
    etiquetas: ["livro"],
    texto: "Raskolnikov e a machadinha de Petersburgo.",
  });
  await post("/alimentar", admin, {
    titulo: "dracula.pdf", fonte: "dracula.pdf", nivel: "familia",
    etiquetas: ["livro"], texto: "O conde Dracula no castelo da familia.",
  });
  await post("/alimentar", admin, {
    titulo: "aviso.pdf", fonte: "aviso.pdf", nivel: "publico",
    etiquetas: ["livro"], texto: "Aviso publico na praca para todos.",
  });
  await post("/alimentar", admin, {
    titulo: "regras.txt", fonte: "regras.txt", nivel: "so_pai",
    texto: "Regras do oficial, documento e nao livro.",
  });
  const capa = await armario.guardarImagem({
    titulo: "crime pagina 1", origem: "pdf", pagina: 1,
    documento_titulo: "crime.pdf", nivel: "so_pai",
    impressao_digital: "capa-item4", dados: Buffer.from([255, 216, 255, 217]),
  });

  const buscaSoPai = await post("/buscar", ligacao,
    { pergunta: "machadinha Petersburgo", nivel: "so_pai" });
  confere("ligacao nivel so_pai acha livro so_pai em /buscar",
    buscaSoPai.corpo.achados.some((a) => a.titulo === "crime.pdf"));

  const buscaCabecalho = await post("/buscar",
    { ...ligacao, "x-diamante-nivel": "so_pai" },
    { pergunta: "machadinha Petersburgo" });
  confere("ligacao so com cabecalho so_pai tambem acha",
    buscaCabecalho.corpo.achados.some((a) => a.titulo === "crime.pdf"));

  const buscaSemNivel = await post("/buscar", ligacao,
    { pergunta: "machadinha Petersburgo" });
  confere("ligacao sem nivel continua familia: nao ve so_pai",
    buscaSemNivel.corpo.achados.length === 0);

  const buscaInvalido = await post("/buscar", ligacao,
    { pergunta: "machadinha Petersburgo", nivel: "chefao" });
  confere("nivel invalido cai para familia, sem quebrar",
    buscaInvalido.status === 200 && buscaInvalido.corpo.achados.length === 0);

  const buscaPublico = await post("/buscar", ligacao,
    { pergunta: "conde castelo praca", nivel: "publico" });
  confere("ligacao publico so ve publico",
    buscaPublico.corpo.achados.length >= 1 &&
    buscaPublico.corpo.achados.every((a) => a.nivel === "publico"));

  const docsSoPai = await get("/documentos?nivel=so_pai", ligacao);
  confere("ligacao so_pai lista todos em /documentos, pdf formato pdf",
    docsSoPai.corpo.documentos.length === 4 &&
    docsSoPai.corpo.documentos.some((d) =>
      d.titulo === "crime.pdf" && d.formato === "pdf" &&
      d.nivel === "so_pai") &&
    docsSoPai.corpo.documentos.some((d) =>
      d.titulo === "regras.txt" && d.formato === "txt"));

  const docsSemNivel = await get("/documentos", ligacao);
  confere("ligacao sem nivel em /documentos so publico",
    docsSemNivel.corpo.documentos.length === 1 &&
    docsSemNivel.corpo.documentos.every(
      (d) => d.nivel === "publico") &&
    !docsSemNivel.corpo.documentos.some((d) => d.nivel === "so_pai"));

  const imagensSoPai = await get("/imagens?nivel=so_pai", ligacao);
  confere("ligacao so_pai ve imagem so_pai em /imagens",
    imagensSoPai.corpo.imagens.some((i) => i.id === capa.imagem.id));

  const imagensSemNivel = await get("/imagens", ligacao);
  confere("ligacao sem nivel nao ve imagem so_pai",
    !imagensSemNivel.corpo.imagens.some((i) => i.id === capa.imagem.id));

  const imagemSoPai = await fetch(
    base + "/imagem/" + capa.imagem.id + "?nivel=so_pai",
    { headers: ligacao });
  confere("ligacao so_pai recebe os bytes da imagem so_pai",
    imagemSoPai.status === 200 &&
    (await imagemSoPai.arrayBuffer()).byteLength === 4);

  const imagemFamilia = await fetch(
    base + "/imagem/" + capa.imagem.id, { headers: ligacao });
  confere("ligacao sem nivel nao recebe imagem so_pai (404)",
    imagemFamilia.status === 404);

  const chatSoPai = await post("/chat", ligacao,
    { pergunta: "quantos livros voce tem?", nivel: "so_pai" });
  confere("chat da ligacao so_pai conta os 3 livros, txt fora",
    chatSoPai.corpo.total_armario_onix === 3 &&
    chatSoPai.corpo.resposta.includes("Crime"));

  const chatSemNivel = await post("/chat", ligacao,
    { pergunta: "quantos livros voce tem?" });
  confere("chat da ligacao sem nivel conta so publico",
    chatSemNivel.corpo.total_armario_onix === 1);

  const chatAdmin = await post("/chat", admin,
    { pergunta: "quantos livros voce tem?" });
  confere("chat do pai (admin) pega em tudo: 3 livros",
    chatAdmin.corpo.total_armario_onix === 3);

  const fechadas = await Promise.all([
    post("/buscar", semChave, { pergunta: "machadinha", nivel: "so_pai" }),
    get("/documentos?nivel=so_pai", semChave),
    get("/imagens?nivel=so_pai", semChave),
    fetch(base + "/imagem/" + capa.imagem.id + "?nivel=so_pai")
      .then((r) => ({ status: r.status })),
    post("/chat", semChave, { pergunta: "quantos livros?", nivel: "so_pai" }),
  ]);
  confere("sem chave continua 401 em todas as portas",
    fechadas.every((r) => r.status === 401));

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  process.exit(passou === total ? 0 : 1);
});
