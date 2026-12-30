// Prova local da casa do Onix, sem Mongo real (memoria de teste).
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste";
process.env.LIGACAO_TURQUESA_KEY = "chave-ligacao-de-teste";
const { servidor } = require("../server");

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

  const saude = await fetch(base + "/health").then((r) => r.json());
  confere("health responde e diz o banco de teste",
    saude.ok && saude.banco === "memoria_local_teste");

  const semChave = await post("/buscar", { "content-type": "application/json" },
    { pergunta: "dracula" });
  confere("porta protegida sem chave responde 401", semChave.status === 401);

  const livro = "Dracula chegou ao castelo. ".repeat(300) +
    "No final, o conde e derrotado e Mina fica livre.";
  const alimentado = await post("/alimentar", admin,
    { titulo: "Dracula teste", texto: livro, nivel: "familia" });
  confere("alimentar guarda em pedacos com ficha",
    alimentado.corpo.documento.quantidade_pedacos > 1 &&
    !!alimentado.corpo.documento.impressao_digital);

  const repetido = await post("/alimentar", admin,
    { titulo: "Dracula de novo", texto: livro, nivel: "familia" });
  confere("duplicado reconhecido pela impressao digital",
    repetido.corpo.duplicado === true);

  await post("/alimentar", admin, {
    titulo: "Segredo do pai", nivel: "so_pai",
    texto: "O codigo da gaveta do oficial fica guardado aqui.",
  });
  const buscaLigacao = await post("/buscar", ligacao,
    { pergunta: "codigo gaveta oficial", nivel: "so_pai" });
  // Item 4 (decisao do pai 2026-12-30): ligacao pedindo so_pai
  // agora pega so_pai; antes esta prova era o contrario.
  confere("ligacao da Turquesa pedindo so_pai pega memoria so-pai",
    buscaLigacao.corpo.achados.length >= 1 &&
    buscaLigacao.corpo.achados[0].nivel === "so_pai");

  const buscaFinal = await post("/buscar", admin,
    { pergunta: "final conde derrotado Mina livre", nivel: "so_pai" });
  confere("busca acha o final do livro alimentado",
    buscaFinal.corpo.achados.some((a) => a.trecho.includes("Mina")));

  const segredo = await post("/alimentar", admin, {
    titulo: "Nao pode", texto: "minha api_key = abc123", nivel: "so_pai",
  });
  confere("segredo barrado no alimentar", segredo.status === 400);

  const correcao = await post("/corrigir", admin, {
    errado: "dizer pronto sem provar", certo: "provar antes de dizer pronto",
  });
  confere("correcao vira regra so-pai",
    correcao.corpo.regra.nivel === "so_pai");

  const estado = await fetch(base + "/estado", { headers: admin })
    .then((r) => r.json());
  confere("estado conta documentos e pedacos",
    estado.documentos === 2 && estado.pedacos > 2);

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  process.exit(passou === total ? 0 : 1);
});
