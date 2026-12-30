// Prova da visao de foto + pesquisa 2026-12-30: foto vai
// no campo foto do corpo exato da Turquesa, foto_recebida e
// pesquisa voltam pra tela, mensagem vazia com foto entra,
// formato/tamanho errados barram honesto, foto nao entra
// no historico guardado e sem cerebro ele nao finge que viu.
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste";
process.env.LIGACAO_TURQUESA_KEY = "chave-ligacao-de-teste";
const http = require("http");
const { servidor, armario } = require("../server");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}

const capturas = [];
const cerebroFalso = http.createServer((req, res) => {
  let dados = "";
  req.on("data", (p) => { dados += p; });
  req.on("end", () => {
    const corpo = JSON.parse(dados || "{}");
    capturas.push({ url: req.url, cabecalhos: req.headers, corpo });
    const responderJson = (objeto) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(objeto));
    };
    if (String(corpo.mensagem || "").includes("pesquisa")) {
      return responderJson({
        ok: true, resposta: "Noticia de hoje com fonte, pai.",
        cerebro: "rodizio da Casa (falso)", pedacos_usados: [],
        busca_conjunta: { estado: "ok", pedacos_onix: 0 },
        foto_recebida: false,
        pesquisa: {
          estado: "ok", consulta: "noticia de hoje",
          fontes: [
            { titulo: "Fonte Um", url: "https://exemplo.com/um", trecho: "trecho um" },
            { titulo: "Fonte Dois", url: "https://exemplo.com/dois", trecho: "trecho dois" },
          ],
        },
        inventario: null, conversas_usadas: 0,
        aprendizado: null, regras_usadas: 0,
      });
    }
    return responderJson({
      ok: true,
      resposta: "Vi a foto: um louro verde de cabeca amarela.",
      cerebro: "rodizio da Casa (falso)", pedacos_usados: [],
      busca_conjunta: { estado: "ok", pedacos_onix: 0 },
      foto_recebida: !!corpo.foto,
      pesquisa: { estado: "nao-pedida", consulta: null, fontes: [] },
      inventario: null, conversas_usadas: 0,
      aprendizado: null, regras_usadas: 0,
    });
  });
});

const FOTO = "data:image/jpeg;base64," +
  Buffer.from("foto-falsa-do-louro").toString("base64");

cerebroFalso.listen(0, () => servidor.listen(0, async () => {
  const base = "http://127.0.0.1:" + servidor.address().port;
  process.env.CASA_TURQUESA_URL =
    "http://127.0.0.1:" + cerebroFalso.address().port;
  process.env.DIAMANTE_BLACK_KEY = "chave-filha-de-teste";
  process.env.CASA_CHAT_CAMINHO = "/cliente/diamante-black/conversar";
  const admin = { "content-type": "application/json", "x-onix-key": "chave-admin-de-teste" };
  const post = (rota, cab, corpo) => fetch(base + rota, {
    method: "POST", headers: cab, body: JSON.stringify(corpo),
  }).then(async (r) => ({ status: r.status, corpo: await r.json() }));
  const get = (rota, cab) => fetch(base + rota, { headers: cab })
    .then(async (r) => ({ status: r.status, corpo: await r.json() }));

  const comFoto = await post("/chat", admin, {
    pergunta: "o que vc ve nessa foto filho", nivel: "so_pai", foto: FOTO,
  });
  const captura = capturas[capturas.length - 1];
  confere("foto repassada no campo foto do corpo exato",
    captura.url === "/cliente/diamante-black/conversar" &&
    captura.cabecalhos["x-diamante-black-key"] === "chave-filha-de-teste" &&
    captura.corpo.foto === FOTO &&
    captura.corpo.mensagem === "o que vc ve nessa foto filho" &&
    captura.corpo.nivel === "so_pai" &&
    Array.isArray(captura.corpo.contexto_onix) &&
    Array.isArray(captura.corpo.historico));
  confere("foto_recebida e pesquisa lidos e devolvidos",
    comFoto.corpo.foto_recebida === true &&
    comFoto.corpo.foto_enviada === true &&
    comFoto.corpo.cerebro_ligado === true &&
    comFoto.corpo.resposta.includes("louro verde") &&
    comFoto.corpo.pesquisa.estado === "nao-pedida");

  const soFoto = await post("/chat", admin, {
    pergunta: "", nivel: "so_pai", foto: FOTO,
  });
  confere("mensagem vazia com foto e aceita",
    soFoto.status === 200 && soFoto.corpo.foto_recebida === true &&
    capturas[capturas.length - 1].corpo.mensagem === "");

  const pesquisa = await post("/chat", admin, {
    pergunta: "pesquisa na internet uma noticia de hoje", nivel: "so_pai",
  });
  confere("pesquisa volta com fontes exatas, sem reescrever",
    pesquisa.corpo.pesquisa.estado === "ok" &&
    pesquisa.corpo.pesquisa.fontes.length === 2 &&
    pesquisa.corpo.pesquisa.fontes[0].titulo === "Fonte Um" &&
    pesquisa.corpo.pesquisa.fontes[0].url === "https://exemplo.com/um" &&
    !("foto" in capturas[capturas.length - 1].corpo));

  const formatoErrado = await post("/chat", admin, {
    pergunta: "ve isso", nivel: "so_pai",
    foto: "data:application/pdf;base64,AAAA",
  });
  confere("formato errado barrado honesto, sem chamar o cerebro",
    formatoErrado.status === 400 &&
    formatoErrado.corpo.erro.includes("formato"));

  const gigante = await post("/chat", admin, {
    pergunta: "ve isso", nivel: "so_pai",
    foto: "data:image/jpeg;base64," + "A".repeat(6_100_000),
  });
  confere("foto gigante barrada honesto no teto",
    gigante.status === 400 && gigante.corpo.erro.includes("grande demais"));

  const historico = await get("/historico?nivel=so_pai", admin);
  const textoHistorico = JSON.stringify(historico.corpo);
  confere("foto fora do historico guardado, so a marca [foto]",
    historico.corpo.historico.some((t) =>
      t.pergunta.startsWith("[foto]")) &&
    !textoHistorico.includes("base64") &&
    !textoHistorico.includes(FOTO.slice(30, 60)));

  delete process.env.CASA_TURQUESA_URL;
  delete process.env.DIAMANTE_BLACK_KEY;
  const semCerebro = await post("/chat", admin, {
    pergunta: "o que vc ve", nivel: "so_pai", foto: FOTO,
  });
  confere("sem cerebro, fallback honesto: nao finge que viu",
    semCerebro.corpo.cerebro_ligado === false &&
    semCerebro.corpo.foto_recebida === false &&
    semCerebro.corpo.resposta.includes("não consigo ver a foto"));

  const semChave = await post("/chat",
    { "content-type": "application/json" },
    { pergunta: "ve", nivel: "so_pai", foto: FOTO });
  confere("sem chave continua 401 mesmo com foto",
    semChave.status === 401);

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  cerebroFalso.close();
  process.exit(passou === total ? 0 : 1);
}));
