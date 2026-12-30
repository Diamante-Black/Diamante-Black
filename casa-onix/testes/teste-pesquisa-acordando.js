// Prova da Casa acordando 2026-12-30: o pai pediu
// "Faca uma pesquisa pra mim onde eu acho um notebook
// barato" e a tela mostrou erro cru de JSON porque a
// resposta era pagina HTML de acordando/erro do Render.
// Agora: rodizio tenta 1, 2, 3 vezes (ajuste do pai):
// HTML, HTML e JSON certo na terceira = resposta certa;
// HTML nas tres vira falha honesta em
// portugues simples; 401 nao repete. Tela le a resposta
// como texto primeiro e nunca mostra erro de programacao.
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste";
process.env.LIGACAO_TURQUESA_KEY = "chave-ligacao-de-teste";
process.env.CASA_CHAT_RETRY_MS = "50";
const http = require("http");
const fs = require("fs");
const path = require("path");
const { servidor } = require("../server");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}

const chamadas = { notebook: 0, sempreHtml: 0, chaveErrada: 0 };
const PAGINA_ACORDANDO = "<!DOCTYPE html><html><head>" +
  "<title>Acordando</title></head><body>espera ai</body></html>";
const cerebroFalso = http.createServer((req, res) => {
  let dados = "";
  req.on("data", (p) => { dados += p; });
  req.on("end", () => {
    const corpo = JSON.parse(dados || "{}");
    const mensagem = String(corpo.mensagem || "");
    const html = () => {
      res.writeHead(503, { "content-type": "text/html" });
      res.end(PAGINA_ACORDANDO);
    };
    if (mensagem.includes("notebook barato")) {
      chamadas.notebook++;
      if (chamadas.notebook < 3) return html();
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify({
        ok: true,
        resposta: "Pesquisei, pai: notebook barato tem nessas lojas.",
        cerebro: "rodizio da Casa (falso)", pedacos_usados: [],
        busca_conjunta: { estado: "ok", pedacos_onix: 0 },
        foto_recebida: false,
        pesquisa: {
          estado: "ok", consulta: "notebook barato",
          fontes: [{ titulo: "Loja Um",
            url: "https://exemplo.com/notebook", trecho: "preco" }],
        },
        inventario: null, conversas_usadas: 0,
        aprendizado: null, regras_usadas: 0,
      }));
    }
    if (mensagem.includes("sempre html")) {
      chamadas.sempreHtml++;
      return html();
    }
    if (mensagem.includes("chave errada")) {
      chamadas.chaveErrada++;
      res.writeHead(401, { "content-type": "application/json" });
      return res.end(JSON.stringify(
        { ok: false, erro: "chave nao aceita" }));
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({
      ok: true, resposta: "Papo normal, pai.",
      cerebro: "rodizio da Casa (falso)", pedacos_usados: [],
      pesquisa: { estado: "nao-pedida", consulta: null, fontes: [] },
    }));
  });
});

cerebroFalso.listen(0, () => servidor.listen(0, async () => {
  const base = "http://127.0.0.1:" + servidor.address().port;
  process.env.CASA_TURQUESA_URL =
    "http://127.0.0.1:" + cerebroFalso.address().port;
  process.env.DIAMANTE_BLACK_KEY = "chave-filha-de-teste";
  process.env.CASA_CHAT_CAMINHO = "/cliente/diamante-black/conversar";
  const admin = { "content-type": "application/json",
    "x-onix-key": "chave-admin-de-teste" };
  const post = (corpo) => fetch(base + "/chat", {
    method: "POST", headers: admin, body: JSON.stringify(corpo),
  }).then(async (r) => ({ status: r.status, corpo: await r.json() }));

  const notebook = await post({
    pergunta: "Faça uma pesquisa pra mim onde eu acho um notebook barato",
    nivel: "so_pai",
  });
  confere("HTML, HTML e JSON certo na terceira tentativa",
    chamadas.notebook === 3 &&
    notebook.corpo.cerebro_ligado === true &&
    notebook.corpo.resposta.includes("notebook barato") &&
    notebook.corpo.pesquisa.estado === "ok" &&
    notebook.corpo.pesquisa.fontes[0].url ===
      "https://exemplo.com/notebook");

  const sempre = await post({
    pergunta: "pesquisa sempre html pra mim", nivel: "so_pai",
  });
  const textoSempre = JSON.stringify(sempre.corpo);
  confere("HTML nas tres: 3 tentativas no total, sem laco",
    chamadas.sempreHtml === 3);
  confere("falha final simples, sem erro cru de programacao",
    sempre.corpo.cerebro_ligado === false &&
    sempre.corpo.resposta.includes("acordando do sono do Render") &&
    sempre.corpo.resposta.includes("pergunta de novo") &&
    !/unexpected|doctype|is not valid json/i.test(textoSempre));

  const chave = await post({
    pergunta: "teste chave errada", nivel: "so_pai",
  });
  confere("401 nao repete: uma chamada so, recado simples",
    chamadas.chaveErrada === 1 &&
    chave.corpo.resposta.includes("chave do Diamante Black") &&
    !/unexpected|doctype/i.test(JSON.stringify(chave.corpo)));

  const pagina = await fetch(base + "/").then((r) => r.text());
  confere("tela le resposta como texto e tenta de novo acordando",
    pagina.includes("lerRespostaChatSegura") &&
    pagina.includes("Tentando de novo") &&
    pagina.includes("mensagemSimplesChat"));

  const codigoChat = fs.readFileSync(
    path.join(__dirname, "..", "lib", "chat.js"), "utf8");
  confere("valores reais da Turquesa no codigo: 120s, 5s e 15s",
    codigoChat.includes("|| 120000") &&
    codigoChat.includes("|| 5000") &&
    codigoChat.includes("baseRetry * 3") &&
    pagina.includes("tentativa===0?5000:15000"));

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  cerebroFalso.close();
  process.exit(passou === total ? 0 : 1);
}));
