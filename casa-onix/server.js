// Casa do Onix - estrutura do Diamante Black (segundo armario).
// Sem Chave Mestra, sem copia de chave de API. Chaves so por variavel.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { Armario } = require("./lib/armario");
const { iniciarUpload, receberFatia, finalizarUpload } = require("./lib/arquivo");
const { responderChat, responderWhatsAppRapido } =
  require("./lib/chat");
const { ICONES_PWA } = require("./lib/icones-pwa");
// WhatsApp 2026-12-30 (ordem do pai): painel de pareamento
// igual o Diamante Bot, motor em arquivo proprio. Teste
// local usa motor falso por variavel, nunca pareia de
// verdade; producao nao precisa de variavel nova.
const { WhatsAppDiamante } = require("./lib/whatsapp");
// RAG do irmao (2026-12-30, pacote sobre 879273d):
// Gemini bibliotecaria organizando os armarios.
const rag = require("./lib/rag");
const armario = new Armario();
const whatsapp = new WhatsAppDiamante(
  armario,
  (texto, nivel, contexto) =>
    responderWhatsAppRapido(armario, texto, nivel, contexto),
  { motorFalso: process.env.ONIX_WHATSAPP_FALSO === "sim" });
const LIGADO = () => (process.env.DIAMANTE_BLACK_LIGADO || "sim") !== "nao";

// Teste automatico das duas Gemini ao subir (correcao do
// pai, 2026-12-30: "pedir pra vc testar nao eu"): a casa
// testa as duas UMA vez na subida, guarda so ok/erro de
// cada uma e o /health mostra so esse estado, sem valor
// de chave, sem nome de variavel e sem conteudo. Assim o
// Onix le o /health e reporta sem o pai tocar em nada.
// Botao na aba Chave continua pra retestar quando quiser.
let estadoGemini = ["testando", "testando"];
// Diagnostico 2026-12-30: pai trocou as chaves e deu erro
// nas duas; /health mostra tambem o codigo HTTP e motivo
// curto de cada uma (nunca valor de chave), pro Onix
// saber o motivo sem o pai tocar em nada.
let diagnosticoGemini = [null, null];
async function testarGeminiAoSubir() {
  try {
    const bibliotecario = require("./lib/bibliotecario");
    const r = await bibliotecario.testarBibliotecarioGemini();
    const estado = (resultado) => !resultado ? "erro"
      : resultado.ok ? "ok"
      : resultado.sem_chave ? "sem_chave" : "erro";
    estadoGemini = [estado(r.primeira), estado(r.segunda)];
    const diag = (resultado) => !resultado ? null
      : { codigo: resultado.codigo || null,
          motivo: resultado.ok ? "ok"
            : String(resultado.motivo || resultado.recado || "")
                .slice(0, 180) };
    diagnosticoGemini = [diag(r.primeira), diag(r.segunda)];
    // Teste tambem conta como chamada nossa do dia.
    if (r.primeira && !r.primeira.sem_chave)
      await rag.registrarUso(armario, 0,
        r.primeira.modelo, r.primeira.codigo);
    if (r.segunda && !r.segunda.sem_chave)
      await rag.registrarUso(armario, 1,
        r.segunda.modelo, r.segunda.codigo);
  } catch { estadoGemini = ["erro", "erro"]; }
  return estadoGemini;
}

// Entrada com chave 2026-12-30 (pedido do pai, igual a
// Turquesa): comparacao segura (hash + timingSafeEqual,
// sem vazar tamanho) contra as variaveis que ja existem
// no Render. O pai usa a chave do Diamante Black, entao
// DIAMANTE_BLACK_KEY tambem vale como chave do painel,
// alem da ONIX_ADMIN_KEY. Valor de chave nunca entra em
// codigo, log ou resposta; sem variavel nova obrigatoria.
const crypto = require("crypto");
function valorConfere(recebida, esperada) {
  if (!esperada || !recebida) return false;
  const a = crypto.createHash("sha256").update(String(recebida)).digest();
  const b = crypto.createHash("sha256").update(String(esperada)).digest();
  return crypto.timingSafeEqual(a, b);
}
function chaveConfere(req, nomeVariavel) {
  return valorConfere(req.headers["x-onix-key"] || "",
    process.env[nomeVariavel]);
}
const ehAdmin = (req) => chaveConfere(req, "ONIX_ADMIN_KEY") ||
  chaveConfere(req, "DIAMANTE_BLACK_KEY");
const ehLigacao = (req) => chaveConfere(req, "LIGACAO_TURQUESA_KEY");

// Ajuste Turquesa 2026-12-30: nivel vem do corpo, da query ou do
// cabecalho x-diamante-nivel. Item 4 NAO liberado: ligacao segue
// rebaixada (so_pai vira familia) ate o "pode" separado do pai.
const NIVEIS_ACEITOS = ["publico", "familia", "so_pai"];
function nivelPedido(req, informado, padraoAdmin = "so_pai") {
  const pedido = NIVEIS_ACEITOS.includes(informado) ? informado
    : (NIVEIS_ACEITOS.includes(req.headers["x-diamante-nivel"])
      ? req.headers["x-diamante-nivel"] : null);
  if (ehAdmin(req)) return pedido || padraoAdmin;
  if (!pedido || pedido === "so_pai") return "familia";
  return pedido;
}

// Item 4 LIBERADO pelo pai em 2026-12-30: "Abre tudo pai
// familia e publico ele tem que pegar em tudo!" A ligacao da
// Casa passa a valer no nivel que ela mandar (corpo, query ou
// x-diamante-nivel), inclusive so_pai, sem rebaixar. Sem nivel
// ou nivel invalido: familia, como antes. Sem chave: 401 como
// sempre; abertura e para a Casa com a chave, nao pra internet.
// Niveis sao hierarquia no armario: so_pai pega so_pai+familia
// +publico, familia pega familia+publico, publico so publico.
function nivelPedido(req, informado, padraoAdmin = "so_pai") {
  const pedido = NIVEIS_ACEITOS.includes(informado) ? informado
    : (NIVEIS_ACEITOS.includes(req.headers["x-diamante-nivel"])
      ? req.headers["x-diamante-nivel"] : null);
  if (ehAdmin(req)) return pedido || padraoAdmin;
  return pedido || "familia";
}

function responder(res, codigo, objeto) {
  const corpo = JSON.stringify(objeto);
  // Sem cache: numero de status/varredura e sempre o
  // atual do Mongo, nunca copia velha do navegador.
  res.writeHead(codigo, { "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store" });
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
    // Monitor 24/7 (2026-12-30): o UptimeRobot bate com HEAD,
    // nao GET. /health e / aceitam HEAD igual GET, respondendo
    // 200 com os mesmos cabecalhos e sem corpo, como manda o
    // HTTP. Antes HEAD caia no 404 e o monitor acusava a casa
    // caida mesmo ela estando de pe.
    if ((req.method === "GET" || req.method === "HEAD") &&
        url.pathname === "/health") {
      const estado = await armario.estado();
      const saude = {
        ok: true, casa: "onix", ligado: LIGADO(), banco: estado.modo,
        gemini: estadoGemini,
        gemini_diagnostico: diagnosticoGemini,
      };
      if (req.method === "HEAD") {
        res.writeHead(200, {
          "content-type": "application/json; charset=utf-8",
          "content-length": Buffer.byteLength(JSON.stringify(saude)),
        });
        return res.end();
      }
      return responder(res, 200, saude);
    }
    if ((req.method === "GET" || req.method === "HEAD") &&
        url.pathname === "/") {
      const pagina = fs.readFileSync(path.join(__dirname, "public", "index.html"), "utf8");
      if (req.method === "HEAD") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "content-length": Buffer.byteLength(pagina) });
        return res.end();
      }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store" });
      return res.end(pagina);
    }
    // PWA 2026-12-30 (pedido do pai): manifest, icones com a
    // cara do Diamante Black e service worker rede-primeiro
    // sem cache, servidos GET e HEAD igual (licao do monitor).
    // Publicos de proposito: icone e manifest nao tem segredo.
    const arquivosPwa = {
      "/manifest.webmanifest": "application/manifest+json; charset=utf-8",
      "/icone-192.png": "image/png",
      "/icone-512.png": "image/png",
      "/icone-maskable-192.png": "image/png",
      "/icone-maskable-512.png": "image/png",
      "/sw.js": "text/javascript; charset=utf-8",
      // Cara do Diamante Black 2026-12-30 (pedido do pai):
      // a mesma imagem do icone 512, rota propria pro chat
      // devolver quando pedirem foto dele/como ele e.
      "/cara-diamante-black.png": "image/png",
    };
    if ((req.method === "GET" || req.method === "HEAD") &&
        arquivosPwa[url.pathname]) {
      // Icone vem do base64 de lib/icones-pwa.js (o push so
      // aceita texto); manifest e sw vem do arquivo em public.
      const chaveIcone = url.pathname === "/cara-diamante-black.png"
        ? "/icone-512.png" : url.pathname;
      const arquivo = ICONES_PWA[chaveIcone]
        ? Buffer.from(ICONES_PWA[chaveIcone], "base64")
        : fs.readFileSync(
          path.join(__dirname, "public", url.pathname.slice(1)));
      res.writeHead(200, {
        "content-type": arquivosPwa[url.pathname],
        "content-length": arquivo.length,
        "cache-control": url.pathname === "/sw.js"
          ? "no-store" : "public, max-age=86400",
      });
      return res.end(req.method === "HEAD" ? undefined : arquivo);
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
    // Ajuste Turquesa: /buscar aceita x-diamante-nivel e devolve
    // imagem_id quando houver; /documentos filtra por nivel.
    if (req.method === "POST" && url.pathname === "/buscar") {
      if (!ehAdmin(req) && !ehLigacao(req))
        return responder(res, 401, { erro: "sem chave" });
      const corpo = await lerCorpo(req);
      const nivel = nivelPedido(req, corpo.nivel);
      const resultado = await armario.buscarComImagem(
        corpo.pergunta || "", nivel, corpo.limite);
      return responder(res, 200, resultado);
    }
    if (req.method === "GET" && url.pathname === "/documentos") {
      if (!ehAdmin(req) && !ehLigacao(req))
        return responder(res, 401, { erro: "sem chave" });
      const informado = url.searchParams.get("nivel") ||
        req.headers["x-diamante-nivel"];
      const nivel = ehAdmin(req) && !informado
        ? null : nivelPedido(req, informado);
      return responder(res, 200, {
        documentos: await armario.documentosFiltrados(nivel),
      });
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
    // Entrada com chave 2026-12-30: confere a chave digitada
    // (cabecalho x-onix-key ou corpo {chave}) contra as
    // variaveis existentes e responde so ok/erro simples,
    // sem devolver segredo nenhum.
    if (req.method === "POST" && url.pathname === "/entrar") {
      if (!process.env.ONIX_ADMIN_KEY && !process.env.DIAMANTE_BLACK_KEY)
        return responder(res, 503,
          { erro: "chave ainda não configurada nesta casa" });
      let recebida = req.headers["x-onix-key"] || "";
      if (!recebida) {
        const corpo = await lerCorpo(req).catch(() => ({}));
        recebida = corpo.chave || "";
      }
      const confere = valorConfere(recebida, process.env.ONIX_ADMIN_KEY) ||
        valorConfere(recebida, process.env.DIAMANTE_BLACK_KEY);
      if (!confere)
        return responder(res, 401, { erro: "chave não confere" });
      return responder(res, 200, { ok: true });
    }
    // Marcador de memoria: aberto sem chave, so numeros, sem
    // titulos (decisao do pai). Ultimos so com chave admin.
    if (req.method === "GET" && url.pathname === "/memoria") {
      return responder(res, 200, await armario.usoBanco(ehAdmin(req)));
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
    // Item 4: /imagens aceita nivel da ligacao (query ou
    // x-diamante-nivel), inclusive so_pai, sem rebaixar.
    if (req.method === "GET" && url.pathname === "/imagens") {
      if (!ehAdmin(req) && !ehLigacao(req))
        return responder(res, 401, { erro: "sem chave" });
      const nivel = nivelPedido(req, url.searchParams.get("nivel"));
      return responder(res, 200, { imagens: await armario.listarImagens(nivel) });
    }
    if (req.method === "GET" && url.pathname === "/imagens") {
      if (!ehAdmin(req) && !ehLigacao(req))
        return responder(res, 401, { erro: "sem chave" });
      const nivel = ehAdmin(req) ? (url.searchParams.get("nivel") || "so_pai") : "familia";
      return responder(res, 200, { imagens: await armario.listarImagens(nivel) });
    }
    // Ajuste Turquesa: /imagem/:id aceita x-diamante-nivel,
    // ligacao rebaixada como sempre (item 4 nao liberado).
    if (req.method === "GET" && url.pathname.startsWith("/imagem/")) {
      if (!ehAdmin(req) && !ehLigacao(req))
        return responder(res, 401, { erro: "sem chave" });
      const nivel = nivelPedido(req, url.searchParams.get("nivel"));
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
    // Visao de foto 2026-12-30: /chat aceita foto (data URI)
    // com corpo maior, dentro do teto de 8 MB da porta da
    // Casa; mensagem vazia com foto e aceita.
    if (req.method === "POST" && url.pathname === "/chat") {
      if (!ehAdmin(req) && !ehLigacao(req))
        return responder(res, 401, { erro: "sem chave" });
      const corpo = await lerCorpoFoto(req);
      const nivel = nivelPedido(req, corpo.nivel);
      const resultado = await responderChat(
        armario, corpo.pergunta || corpo.mensagem || "", nivel,
        corpo.historico, corpo.foto, corpo.anexo_video);
      return responder(res, resultado.erro ? 400 : 200, resultado);
    }
    // Ajuste Turquesa: /chat aceita historico e x-diamante-nivel.
    if (req.method === "POST" && url.pathname === "/chat") {
      if (!ehAdmin(req) && !ehLigacao(req))
        return responder(res, 401, { erro: "sem chave" });
      const corpo = await lerCorpo(req);
      const nivel = nivelPedido(req, corpo.nivel);
      const resultado = await responderChat(
        armario, corpo.pergunta || corpo.mensagem || "", nivel, corpo.historico);
      return responder(res, resultado.erro ? 400 : 200, resultado);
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
    // Video 2026-12-30: videos guardados comprimidos, ficha
    // sem dados e o video em si com suporte a Range (player
    // do Poco busca pedaco). Nivel igual imagem: ligacao
    // vale no nivel que a Casa mandar, sem chave 401.
    if (req.method === "GET" && url.pathname === "/videos") {
      if (!ehAdmin(req) && !ehLigacao(req))
        return responder(res, 401, { erro: "sem chave" });
      const nivel = nivelPedido(req, url.searchParams.get("nivel"));
      return responder(res, 200,
        { videos: await armario.listarVideos(nivel) });
    }
    if ((req.method === "GET" || req.method === "HEAD") &&
        url.pathname.startsWith("/video/")) {
      if (!ehAdmin(req) && !ehLigacao(req))
        return responder(res, 401, { erro: "sem chave" });
      const nivel = nivelPedido(req, url.searchParams.get("nivel"));
      const video = await armario.obterVideo(
        decodeURIComponent(url.pathname.slice("/video/".length)),
        nivel);
      if (!video)
        return responder(res, 404,
          { erro: "video nao existe ou nivel nao alcanca" });
      const total = video.dados.length;
      const faixa = /^bytes=(\d*)-(\d*)$/
        .exec(req.headers.range || "");
      if (faixa && req.method === "GET") {
        let inicio = faixa[1] ? Number(faixa[1]) : 0;
        let fim = faixa[2] ? Number(faixa[2]) : total - 1;
        if (inicio > fim || inicio >= total)
          return responder(res, 416, { erro: "faixa invalida" });
        fim = Math.min(fim, total - 1);
        res.writeHead(206, {
          "content-type": "video/mp4",
          "content-length": fim - inicio + 1,
          "content-range": "bytes " + inicio + "-" + fim +
            "/" + total,
          "accept-ranges": "bytes",
          "cache-control": "private, no-store",
        });
        return res.end(video.dados.slice(inicio, fim + 1));
      }
      res.writeHead(200, {
        "content-type": "video/mp4",
        "content-length": total,
        "accept-ranges": "bytes",
        "cache-control": "private, no-store",
      });
      return res.end(req.method === "HEAD" ? undefined : video.dados);
    }
    // Historico de conversa 2026-12-30 (pedido do pai): ver e
    // limpar as ultimas 20 trocas do nivel, com a mesma chave.
    // Limpar apaga so o historico da conversa daquele nivel;
    // documento, livro, regra e imagem nao sao tocados.
    if (req.method === "GET" && url.pathname === "/historico") {
      if (!ehAdmin(req) && !ehLigacao(req))
        return responder(res, 401, { erro: "sem chave" });
      const nivel = nivelPedido(req, url.searchParams.get("nivel"));
      const historico = await armario.historicoChat(nivel);
      return responder(res, 200, {
        historico, total: historico.length, teto: 20, nivel,
      });
    }
    if (req.method === "POST" && url.pathname === "/historico/limpar") {
      if (!ehAdmin(req) && !ehLigacao(req))
        return responder(res, 401, { erro: "sem chave" });
      const corpo = await lerCorpo(req);
      const nivel = nivelPedido(req, corpo.nivel);
      return responder(res, 200, await armario.limparHistoricoChat(nivel));
    }
    // Arquivo ou codigo inteiro, montado dos pedacos
    // (comparacao com codigo do irmao, 2026-12-30; aqui
    // sem o lib/rag.js dele, que nao veio no pacote).
    if (req.method === "GET" &&
        url.pathname.startsWith("/arquivo/baixar/")) {
      if (!ehAdmin(req) && !ehLigacao(req))
        return responder(res, 401, { erro: "sem chave" });
      const texto = await armario.textoInteiro(
        decodeURIComponent(
          url.pathname.slice("/arquivo/baixar/".length)),
        nivelPedido(req, url.searchParams.get("nivel")));
      if (!texto)
        return responder(res, 404,
          { erro: "arquivo nao existe ou nivel nao alcanca" });
      res.writeHead(200, {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "private, no-store" });
      return res.end(texto);
    }
    // Narracao Edge TTS (pacote da Cristal, 2026-12-31),
    // adaptado sem express: so admin, voz Antonio Brasil
    // masculina natural e o padrao do pai.
    if (url.pathname === "/api/narracao/vozes" &&
        req.method === "GET") {
      if (!ehAdmin(req)) return responder(res, 401, { erro: "sem chave" });
      const narracao = require("./lib/narracao");
      return responder(res, 200, {
        vozes: Object.entries(narracao.VOZES)
          .map(([id, v]) => ({ id, ...v })),
        padrao: narracao.VOZ_ANTONIO });
    }
    if (url.pathname === "/api/narracao" &&
        req.method === "POST") {
      if (!ehAdmin(req)) return responder(res, 401, { erro: "sem chave" });
      const corpo = await lerCorpo(req);
      const narracao = require("./lib/narracao");
      try {
        const audio = await narracao.gerarNarracao(
          corpo.texto, { voz: corpo.voz,
            velocidade: corpo.velocidade });
        if (!audio)
          return responder(res, 400,
            { erro: "texto vazio ou teto do dia" });
        res.writeHead(200, { "content-type": "audio/mpeg",
          "content-length": audio.length,
          "cache-control": "private, max-age=3600" });
        return res.end(audio);
      } catch {
        return responder(res, 502,
          { erro: "voz nao respondeu, tenta de novo" });
      }
    }
    // Bibliotecario Gemini 2026-12-30: porta admin de
    // teste, chama a Gemini de verdade com a variavel
    // GEMINI_API_KEY do Render e responde so ok/erro
    // simples. Sem variavel: honesto "sem chave".
    // Valor da chave nunca aparece na resposta/log.
    if (req.method === "GET" &&
        url.pathname === "/bibliotecario/teste") {
      if (!ehAdmin(req))
        return responder(res, 401, { erro: "sem chave" });
      const bibliotecario = require("./lib/bibliotecario");
      const r = await bibliotecario
        .testarBibliotecarioGemini();
      return responder(res, 200, r);
    }
    // Biblioteca da Gemini (pacote do irmao): ver e
    // adiantar a organizacao, so admin.
    if (url.pathname === "/biblioteca/status" && req.method === "GET") {
      if (!ehAdmin(req)) return responder(res, 401, { erro: "sem chave" });
      // Cotas honestas: estado/modelo do teste ao subir
      // junto do contador nosso (rag.situacao).
      return responder(res, 200, {
        ...(await rag.situacao(armario)),
        gemini_estado: estadoGemini,
        gemini_diagnostico: diagnosticoGemini });
    }
    if (url.pathname === "/biblioteca/organizar" && req.method === "POST") {
      if (!ehAdmin(req)) return responder(res, 401, { erro: "sem chave" });
      rag.organizar(armario); // segue em segundo plano
      return responder(res, 200, await rag.situacao(armario));
    }
    // Varredura do botao (ordem do pai, 2026-12-30):
    // varre em lotes em segundo plano; a tela acompanha
    // pelo /biblioteca/status ate rodando virar false.
    if (url.pathname === "/biblioteca/varrer" && req.method === "POST") {
      if (!ehAdmin(req)) return responder(res, 401, { erro: "sem chave" });
      rag.varrer(armario).catch(() => {});
      return responder(res, 200, {
        ...(await rag.situacao(armario)),
        gemini_estado: estadoGemini,
        gemini_diagnostico: diagnosticoGemini });
    }
    // WhatsApp 2026-12-30: portas so admin, QR nunca
    // publico. Salvar numeros, ver status/QR, gerar QR e
    // desparear. Sessao e numeros moram no Mongo.
    if (url.pathname.startsWith("/whatsapp/")) {
      if (!ehAdmin(req)) return responder(res, 401, { erro: "sem chave" });
      if (req.method === "GET" && url.pathname === "/whatsapp/status")
        return responder(res, 200, await whatsapp.status());
      if (req.method === "POST" && url.pathname === "/whatsapp/numeros") {
        const corpo = await lerCorpo(req);
        const resultado = await whatsapp.salvarConfig(corpo);
        return responder(res, resultado.erro ? 400 : 200, resultado);
      }
      if (req.method === "POST" && url.pathname === "/whatsapp/qr") {
        const resultado = await whatsapp.gerarQr();
        return responder(res, resultado.erro ? 400 : 200, resultado);
      }
      if (req.method === "POST" &&
          url.pathname === "/whatsapp/pairing") {
        const resultado = await whatsapp.gerarPairing();
        return responder(res, resultado.erro ? 400 : 200, resultado);
      }
      if (req.method === "POST" &&
          url.pathname === "/whatsapp/logs/limpar")
        return responder(res, 200, whatsapp.limparLogs());
      if (req.method === "POST" &&
          url.pathname === "/whatsapp/desparear")
        return responder(res, 200, await whatsapp.desparear());
      return responder(res, 404, { erro: "porta nao existe" });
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
    .then((modo) => servidor.listen(porta, () => {
      console.log("casa do Onix de pe, banco:", modo);
      // WhatsApp ja pareado volta sozinho da sessao do Mongo.
      whatsapp.retomar().catch(() => {});
      // Duas Gemini testadas uma vez ao subir; resultado
      // ok/erro de cada uma fica no /health, sem segredo.
      testarGeminiAoSubir().catch(() => {});
      // Varredura em segundo plano (ordem do pai,
      // 2026-12-30): liga sozinha ao subir se ha
      // faltante e anda lote atras de lote ate acabar,
      // pausando no 429 e retomando sem ele tocar.
      // O relogio de 30s so religa a fila se conteudo
      // novo entrou depois de finalizada.
      rag.iniciarFundo(armario);
      setInterval(() => rag.iniciarFundo(armario), 30000);
    }))
    .catch((erro) => {
      console.error("banco nao ligou:", erro.message);
      process.exit(1);
    });
}
module.exports = { servidor, armario, whatsapp,
  testarGeminiAoSubir };

// Visao de foto 2026-12-30: leitura do corpo do /chat com
// teto maior (foto comprimida na tela entra folgada), sem
// passar do corpo de 8 MB que a porta da Casa aceita.
function lerCorpoFoto(req) {
  return new Promise((resolve, reject) => {
    let dados = "";
    req.on("data", (p) => {
      dados += p;
      if (dados.length > 8_500_000) {
        reject(new Error("corpo grande demais pra porta do chat"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try { resolve(dados ? JSON.parse(dados) : {}); }
      catch { reject(new Error("json invalido")); }
    });
    req.on("error", reject);
  });
}
