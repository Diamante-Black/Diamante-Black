// Casa do Onix - estrutura do Diamante Black (segundo armario).
// Sem Chave Mestra, sem copia de chave de API. Chaves so por variavel.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { Armario } = require("./lib/armario");
const { iniciarUpload, receberFatia, finalizarUpload } = require("./lib/arquivo");
const { responderChat } = require("./lib/chat");

const armario = new Armario();
const LIGADO = () => (process.env.DIAMANTE_BLACK_LIGADO || "sim") !== "nao";

function chaveConfere(req, nomeVariavel) {
  const esperada = process.env[nomeVariavel];
  if (!esperada) return false;
  const recebida = req.headers["x-onix-key"] || "";
  return recebida.length === esperada.length && recebida === esperada;
}
const ehAdmin = (req) => chaveConfere(req, "ONIX_ADMIN_KEY");
const ehLigacao = (req) => chaveConfere(req, "LIGACAO_TURQUESA_KEY");

function responder(res, codigo, objeto) {
  const corpo = JSON.stringify(objeto);
  res.writeHead(codigo, { "content-type": "application/json; charset=utf-8" });
  res.end(corpo);
}
function lerCorpo(req) {
  return new Promise((resolve, reject) => {
    let dados = "";
    req.on("data", (p) => {
      dados += p;
      if (dados.length > 2_000_000) { reject(new Error("fatia grande demais")); req.destroy(); }
    });
    req.on("end", () => {
      try { resolve(dados ? JSON.parse(dados) : {}); }
      catch { reject(new Error("json invalido")); }
    });
    req.on("error", reject);
  });
}

const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  try {
    if (req.method === "GET" && url.pathname === "/health") {
      const estado = await armario.estado();
      return responder(res, 200, {
        ok: true, casa: "onix", ligado: LIGADO(), banco: estado.modo,
      });
    }
    if (req.method === "GET" && url.pathname === "/") {
      const pagina = fs.readFileSync(path.join(__dirname, "public", "index.html"), "utf8");
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(pagina);
    }
    if (!LIGADO()) return responder(res, 503, { erro: "casa do Onix desligada" });

    if (req.method === "POST" && url.pathname === "/alimentar") {
      if (!ehAdmin(req)) return responder(res, 401, { erro: "sem chave" });
      const corpo = await lerCorpo(req);
      const resultado = await armario.alimentar(corpo);
      return responder(res, resultado.erro ? 400 : 200, resultado);
    }
    if (req.method === "POST" && url.pathname === "/corrigir") {
      if (!ehAdmin(req)) return responder(res, 401, { erro: "sem chave" });
      const corpo = await lerCorpo(req);
      const resultado = await armario.corrigir(corpo);
      return responder(res, resultado.erro ? 400 : 200, resultado);
    }
    if (req.method === "POST" && url.pathname === "/buscar") {
      if (!ehAdmin(req) && !ehLigacao(req))
        return responder(res, 401, { erro: "sem chave" });
      const corpo = await lerCorpo(req);
      const nivel = ehAdmin(req) ? (corpo.nivel || "so_pai")
        : (corpo.nivel === "so_pai" ? "familia" : (corpo.nivel || "familia"));
      const resultado = await armario.buscar(corpo.pergunta || "", nivel, corpo.limite);
      return responder(res, 200, resultado);
    }
    if (req.method === "GET" && url.pathname === "/documentos") {
      if (!ehAdmin(req) && !ehLigacao(req))
        return responder(res, 401, { erro: "sem chave" });
      return responder(res, 200, { documentos: await armario.listar() });
    }
    if (req.method === "GET" && url.pathname === "/estado") {
      if (!ehAdmin(req) && !ehLigacao(req))
        return responder(res, 401, { erro: "sem chave" });
      return responder(res, 200, await armario.estado());
    }
    // Item 2: arquivo em fatias (so admin alimenta) e imagens guardadas.
    if (req.method === "POST" && url.pathname === "/arquivo/iniciar") {
      if (!ehAdmin(req)) return responder(res, 401, { erro: "sem chave" });
      const corpo = await lerCorpo(req);
      const resultado = iniciarUpload(corpo);
      return responder(res, resultado.erro ? 400 : 200, resultado);
    }
    if (req.method === "POST" && url.pathname === "/arquivo/fatia") {
      if (!ehAdmin(req)) return responder(res, 401, { erro: "sem chave" });
      const resultado = await receberFatia(req,
        req.headers["x-upload-id"] || "", Number(req.headers["x-fatia-numero"]));
      return responder(res, resultado.erro ? (resultado.codigo || 400) : 200, resultado);
    }
    if (req.method === "POST" && url.pathname === "/arquivo/finalizar") {
      if (!ehAdmin(req)) return responder(res, 401, { erro: "sem chave" });
      const corpo = await lerCorpo(req);
      const resultado = await finalizarUpload(armario, corpo.upload_id || "");
      return responder(res, resultado.erro ? (resultado.codigo || 400) : 200, resultado);
    }
    if (req.method === "GET" && url.pathname === "/imagens") {
      if (!ehAdmin(req) && !ehLigacao(req))
        return responder(res, 401, { erro: "sem chave" });
      const nivel = ehAdmin(req) ? (url.searchParams.get("nivel") || "so_pai") : "familia";
      return responder(res, 200, { imagens: await armario.listarImagens(nivel) });
    }
    if (req.method === "GET" && url.pathname.startsWith("/imagem/")) {
      if (!ehAdmin(req) && !ehLigacao(req))
        return responder(res, 401, { erro: "sem chave" });
      const nivel = ehAdmin(req) ? "so_pai" : "familia";
      const imagem = await armario.obterImagem(
        decodeURIComponent(url.pathname.slice("/imagem/".length)), nivel);
      if (!imagem) return responder(res, 404, { erro: "imagem nao existe ou nivel nao alcanca" });
      res.writeHead(200, {
        "content-type": "image/jpeg",
        "content-length": imagem.dados.length,
        "cache-control": "private, no-store",
      });
      return res.end(imagem.dados);
    }
    // Item 3: chat de teste sobre o armario inteiro.
    if (req.method === "POST" && url.pathname === "/chat") {
      if (!ehAdmin(req) && !ehLigacao(req))
        return responder(res, 401, { erro: "sem chave" });
      const corpo = await lerCorpo(req);
      const nivel = ehAdmin(req) ? (corpo.nivel || "so_pai")
        : (corpo.nivel === "so_pai" ? "familia" : (corpo.nivel || "familia"));
      const resultado = await responderChat(armario, corpo.pergunta || "", nivel);
      return responder(res, resultado.erro ? 400 : 200, resultado);
    }
    return responder(res, 404, { erro: "porta nao existe" });
  } catch (erro) {
    console.error("erro", url.pathname, erro.message);
    return responder(res, 500, { erro: "falha honesta: " + erro.message });
  }
});

if (require.main === module) {
  const porta = process.env.PORT || 3000;
  armario.ligar()
    .then((modo) => servidor.listen(porta, () =>
      console.log("casa do Onix de pe, banco:", modo)))
    .catch((erro) => {
      console.error("banco nao ligou:", erro.message);
      process.exit(1);
    });
}
module.exports = { servidor, armario };
