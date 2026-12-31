// Item 2: arquivo sem teto (PDF/TXT/MD/JSON/CSV/ZIP/imagem).
// Upload em fatias para disco temporario, um trabalho pesado por vez.
// Imagem comprimida com a base da Cristal (sharp, menor), largura 1200
// para pagina de leitura (400 era capa no Manga).
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const sharp = require("sharp");
// Video 2026-12-30: compressor em arquivo proprio separado
// (lib/video.js), aqui so o despacho por tipo.
const { VIDEO_EXT, comprimirVideo } = require("./video");
sharp.cache(false); sharp.concurrency(1); // poupa a memoria do Render

const FATIA_BYTES = 384 * 1024;
// Codigo do pai entra solto (2026-12-30, revisao trazida
// por ele): .js/.html e afins de texto guardam em pedacos
// igual livro, tambem dentro de ZIP. Segredo de verdade
// dentro do codigo continua barrado (ver fim do arquivo).
const CODIGO_EXT = [".js", ".mjs", ".cjs", ".ts", ".html",
  ".htm", ".css", ".py", ".php", ".java", ".c", ".cpp",
  ".h", ".sh", ".yml", ".yaml", ".xml", ".sql",
  ".jsx", ".tsx", ".kt", ".go", ".rs"];
const TEXTO_EXT = [".txt", ".md", ".json", ".csv",
  ...CODIGO_EXT];
const IMAGEM_EXT = [".jpg", ".jpeg", ".png", ".webp", ".gif"];
const SEGREDO = /(mongodb(\+srv)?:\/\/|\bapi[_-]?key\b|\btoken\s*[:=]|\bsenha\s*[:=]|\bpassword\s*[:=]|\bcookie\s*[:=]|\b(?:senha|password|token|cookie|chave|api[_-]?key)\s+(?:é|e)\s+\S*\d\S*|\bbearer\s+[a-z0-9._-]{8,})/i;
const envios = new Map();
let processando = false;

function menor(entrada, largura = 1200) {
  return sharp(entrada).rotate()
    .resize({ width: largura, withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 80, mozjpeg: true }).toBuffer();
}
function impressaoArquivo(caminho) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    fs.createReadStream(caminho)
      .on("data", (p) => hash.update(p))
      .on("end", () => resolve(hash.digest("hex")))
      .on("error", reject);
  });
}
function erroMongoCheio(erro) {
  return /quota|storage|space|512|exceeded|full/i.test(erro.message || "")
    ? new Error("MongoDB gratis encheu (512 MB): nada foi cortado escondido, " +
        "libera espaco ou usa outro armario. Detalhe: " + erro.message)
    : erro;
}

// ---------- upload em fatias ----------
function limparEnviosVelhos() {
  const limite = Date.now() - 2 * 60 * 60 * 1000;
  for (const [id, e] of envios) {
    if (e.criado < limite) { fs.rmSync(e.caminho, { force: true }); envios.delete(id); }
  }
}
function iniciarUpload({ nome, tamanho, titulo, etiquetas }) {
  limparEnviosVelhos();
  nome = path.basename(String(nome || "arquivo")).slice(0, 200);
  if (!nome) return { erro: "arquivo sem nome" };
  const id = crypto.randomUUID();
  const caminho = path.join(os.tmpdir(), "onix-upload-" + id);
  fs.writeFileSync(caminho, "");
  envios.set(id, {
    caminho, nome, titulo: String(titulo || "").slice(0, 120),
    etiquetas: (Array.isArray(etiquetas) ? etiquetas : []).slice(0, 12)
      .map((e) => String(e).slice(0, 120)),
    tamanho: Number(tamanho) || 0, recebido: 0, proxima: 0, criado: Date.now(),
  });
  return { upload_id: id, fatia_bytes: FATIA_BYTES, nome };
}
function receberFatia(req, id, numero) {
  return new Promise((resolve) => {
    const envio = envios.get(id);
    const pedacos = [];
    let total = 0;
    req.on("data", (p) => { total += p.length; if (total <= 1024 * 1024) pedacos.push(p); });
    req.on("end", () => {
      if (!envio) return resolve({ erro: "envio nao existe, comeca de novo", codigo: 404 });
      if (total > 1024 * 1024)
        return resolve({ erro: "fatia grande demais, manda em fatias de 384 KB", codigo: 413 });
      if (numero !== envio.proxima)
        return resolve({
          erro: "fatia fora de ordem: esperava a " + envio.proxima +
            ", veio a " + numero + ". Nada do que chegou foi apagado.",
          codigo: 409, proxima: envio.proxima,
        });
      const dados = Buffer.concat(pedacos);
      fs.appendFileSync(envio.caminho, dados);
      envio.recebido += dados.length;
      envio.proxima += 1;
      resolve({ ok: true, recebido: envio.recebido, proxima: envio.proxima });
    });
    req.on("error", () => resolve({ erro: "falha recebendo a fatia", codigo: 500 }));
  });
}
async function finalizarUpload(armario, id) {
  const envio = envios.get(id);
  if (!envio) return { erro: "envio nao existe, comeca de novo", codigo: 404 };
  if (processando)
    return { erro: "casa ocupada com outro arquivo pesado, tenta de novo ja ja (envio guardado)", codigo: 409 };
  if (envio.tamanho > 0 && envio.recebido !== envio.tamanho)
    return {
      erro: "arquivo incompleto: chegaram " + envio.recebido + " de " +
        envio.tamanho + " bytes. Envio guardado, manda o resto.",
      codigo: 400,
    };
  processando = true;
  try {
    const resultado = await processarArquivo(armario, envio.caminho, envio.nome, envio);
    return { ok: true, ...resultado };
  } catch (erro) {
    throw erroMongoCheio(erro);
  } finally {
    processando = false;
    fs.rmSync(envio.caminho, { force: true });
    envios.delete(id);
  }
}

// ---------- guardar texto inteiro, em lotes ----------
async function guardarTexto(armario, caminho, nome, opcoes, textoPronto) {
  const titulo = (opcoes.titulo || nome).slice(0, 120);
  const digital = textoPronto !== undefined
    ? crypto.createHash("sha256").update(textoPronto).digest("hex")
    : await impressaoArquivo(caminho);
  const existente = await armario.documentoPorImpressao(digital);
  if (existente)
    return { nome, tipo: "texto", titulo: existente.titulo, duplicado: true,
      pedacos: existente.quantidade_pedacos, recado: "duplicado reconhecido, ja estava no armario" };
  let comeco = textoPronto !== undefined ? textoPronto.slice(0, 4000) : "";
  if (textoPronto === undefined) {
    const fd = fs.openSync(caminho, "r");
    const buf = Buffer.alloc(8192);
    const lidos = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    comeco = buf.slice(0, lidos).toString("utf8").slice(0, 4000);
  }
  if (SEGREDO.test(titulo + " " + nome + " " + comeco))
    return { nome, tipo: "texto", titulo, erro: "segredo nao entra no armario" };
  const doc = armario.novoDocumentoArquivo({
    titulo, fonte: nome, nivel: "so_pai", etiquetas: opcoes.etiquetas || [],
    impressao_digital: digital,
  });
  let resto = "", lote = [], totalCaracteres = 0;
  const despejar = async (fim) => {
    while (resto.length >= 2000 || (fim && resto.length > 0)) {
      lote.push(resto.slice(0, 2000));
      resto = resto.slice(2000);
      if (lote.length >= 50) { await armario.guardarPedacos(doc, lote); lote = []; }
    }
    if (fim && lote.length) { await armario.guardarPedacos(doc, lote); lote = []; }
  };
  try {
    if (textoPronto !== undefined) {
      totalCaracteres = textoPronto.length;
      resto = textoPronto;
      await despejar(true);
    } else {
      const fluxo = fs.createReadStream(caminho, { encoding: "utf8" });
      for await (const parte of fluxo) {
        totalCaracteres += parte.length;
        resto += parte;
        await despejar(false);
      }
      await despejar(true);
    }
  } catch (erro) {
    await armario.apagarPedacosDocumento(doc.id).catch(() => {});
    throw erroMongoCheio(erro);
  }
  if (!totalCaracteres || !doc.quantidade_pedacos) {
    await armario.apagarPedacosDocumento(doc.id).catch(() => {});
    return { nome, tipo: "texto", titulo, erro: "arquivo de texto vazio" };
  }
  doc.total_caracteres = totalCaracteres;
  await armario.registrarDocumento(doc);
  return { nome, tipo: "texto", titulo, duplicado: false,
    pedacos: doc.quantidade_pedacos, caracteres: totalCaracteres,
    recado: titulo + ": " + doc.quantidade_pedacos + " pedacos, inteiro, sem corte" };
}

// ---------- imagem solta e pagina de PDF ----------
async function guardarImagemComprimida(armario, entrada, dados) {
  const comprimida = await menor(entrada, 1200);
  const digital = crypto.createHash("sha256")
    .update(Buffer.isBuffer(entrada) ? entrada : comprimida).digest("hex");
  const resultado = await armario.guardarImagem({
    ...dados, nivel: "so_pai", impressao_digital: digital,
    tamanho_depois: comprimida.length, dados: comprimida,
  });
  return { ...resultado, tamanho_depois: comprimida.length };
}
async function processarImagem(armario, caminho, nome, opcoes) {
  const antes = fs.statSync(caminho).size;
  const titulo = (opcoes.titulo || nome).slice(0, 120);
  const r = await guardarImagemComprimida(armario, caminho, {
    titulo, titulo_dado: opcoes.titulo || "", fonte: nome,
    etiquetas: opcoes.etiquetas || [],
    origem: "imagem_solta", tamanho_antes: antes,
  });
  return { nome, tipo: "imagem", titulo, duplicado: r.duplicado,
    imagem_id: r.imagem.id, tamanho_antes: antes, tamanho_depois: r.tamanho_depois,
    recado: titulo + ": imagem guardada comprimida (" + antes + " -> " +
      r.tamanho_depois + " bytes)" + (r.duplicado ? ", duplicado reconhecido" : "") };
}

// ---------- PDF: texto quando tem, imagem da pagina quando nao tem ----------
async function processarPdf(armario, caminho, nome, opcoes) {
  const pdfjs = require("pdfjs-dist/legacy/build/pdf.js");
  pdfjs.GlobalWorkerOptions.workerSrc =
    require.resolve("pdfjs-dist/legacy/build/pdf.worker.js");
  const { createCanvas, DOMMatrix, ImageData, Path2D } = require("@napi-rs/canvas");
  if (!global.DOMMatrix) global.DOMMatrix = DOMMatrix;
  if (!global.ImageData) global.ImageData = ImageData;
  if (!global.Path2D) global.Path2D = Path2D;
  const dados = new Uint8Array(fs.readFileSync(caminho));
  const pastaPdfjs = path.dirname(require.resolve("pdfjs-dist/package.json"));
  // Fabrica de tela do @napi-rs/canvas: a do pdfjs pede o pacote "canvas"
  // e o destroy dela derruba o processo com esta tela.
  const fabricaTela = {
    create(largura, altura) {
      const tela = createCanvas(largura, altura);
      return { canvas: tela, context: tela.getContext("2d") };
    },
    reset(telaEContexto, largura, altura) {
      telaEContexto.canvas.width = largura;
      telaEContexto.canvas.height = altura;
    },
    destroy() {},
  };
  const pdf = await pdfjs.getDocument({
    data: dados, disableFontFace: true, canvasFactory: fabricaTela,
    standardFontDataUrl: path.join(pastaPdfjs, "standard_fonts") + "/",
    cMapUrl: path.join(pastaPdfjs, "cmaps") + "/", cMapPacked: true,
  }).promise;
  const textos = [], paginasImagem = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const pagina = await pdf.getPage(n);
    const conteudo = await pagina.getTextContent();
    const texto = conteudo.items.map((i) => i.str).join(" ").trim();
    textos.push(texto);
    if (texto.length < 20) paginasImagem.push(n);
    pagina.cleanup();
  }
  const textoInteiro = textos.filter(Boolean).join("\n\n");
  const entrou = [];
  if (textoInteiro.trim().length >= 20) {
    const r = await guardarTexto(armario, caminho, nome,
      { ...opcoes, titulo: opcoes.titulo || nome }, textoInteiro);
    entrou.push({ ...r, tipo: "pdf-texto", paginas: pdf.numPages });
  }
  let imagensGuardadas = 0, duplicadas = 0;
  for (const n of paginasImagem) {
    const pagina = await pdf.getPage(n);
    const base = pagina.getViewport({ scale: 1 });
    const escala = Math.min(1200 / base.width, 2400 / base.height);
    const vista = pagina.getViewport({ scale: escala });
    const tela = createCanvas(Math.ceil(vista.width), Math.ceil(vista.height));
    await pagina.render({ canvasContext: tela.getContext("2d"), viewport: vista }).promise;
    const png = tela.toBuffer("image/png");
    const r = await guardarImagemComprimida(armario, png, {
      titulo: ((opcoes.titulo || nome) + " - pagina " + n).slice(0, 120),
      titulo_dado: opcoes.titulo ? (opcoes.titulo + " - pagina " + n).slice(0, 120) : "",
      fonte: nome,
      etiquetas: opcoes.etiquetas || [], origem: "pdf_pagina", pagina: n,
      documento_titulo: opcoes.titulo || nome, tamanho_antes: png.length,
    });
    if (r.duplicado) duplicadas += 1; else imagensGuardadas += 1;
    pagina.cleanup();
  }
  await pdf.destroy();
  if (paginasImagem.length)
    entrou.push({ nome, tipo: "pdf-imagens", titulo: nome, paginas: pdf.numPages,
      imagens: imagensGuardadas, duplicadas,
      recado: nome + ": " + paginasImagem.length + " pagina(s) de imagem comprimidas e guardadas" +
        (duplicadas ? " (" + duplicadas + " duplicada(s) reconhecida(s))" : "") });
  if (!entrou.length)
    return { entrou: [], pulou: [{ nome, motivo: "PDF sem texto e sem pagina renderizavel, nada inventado" }] };
  return { entrou, pulou: [] };
}

// ---------- ZIP: desdobra um por vez, erro nao derruba os outros ----------
function processarZip(armario, caminho, nome, opcoes) {
  const yauzl = require("yauzl");
  return new Promise((resolve, reject) => {
    const entrou = [], pulou = [];
    yauzl.open(caminho, { lazyEntries: true }, (erroAbertura, zip) => {
      if (erroAbertura) return reject(new Error("ZIP nao abriu: " + erroAbertura.message));
      zip.on("error", reject);
      zip.on("end", () => resolve({ entrou, pulou }));
      zip.on("entry", async (entrada) => {
        const interno = entrada.fileName;
        try {
          if (/\/$/.test(interno)) { zip.readEntry(); return; }
          const ext = path.extname(interno).toLowerCase();
          if (ext === ".zip") {
            pulou.push({ nome: interno, motivo: "ZIP dentro de ZIP nao desdobro agora" });
            zip.readEntry(); return;
          }
          if (![...TEXTO_EXT, ...IMAGEM_EXT, ...VIDEO_EXT, ".pdf"].includes(ext)) {
            pulou.push({ nome: interno, motivo: "tipo nao suportado" });
            zip.readEntry(); return;
          }
          const temporario = path.join(os.tmpdir(), "onix-zip-" + crypto.randomUUID());
          await new Promise((res, rej) => {
            zip.openReadStream(entrada, (e, fluxo) => {
              if (e) return rej(e);
              const escrita = fs.createWriteStream(temporario);
              fluxo.on("error", rej); escrita.on("error", rej);
              escrita.on("finish", res);
              fluxo.pipe(escrita);
            });
          });
          try {
            const r = await processarArquivo(armario, temporario,
              path.basename(interno), { etiquetas: opcoes.etiquetas || [] }, true);
            entrou.push(...r.entrou); pulou.push(...r.pulou);
          } finally { fs.rmSync(temporario, { force: true }); }
        } catch (erro) {
          pulou.push({ nome: interno, motivo: "falha honesta: " + erroMongoCheio(erro).message });
        }
        zip.readEntry();
      });
      zip.readEntry();
    });
  });
}


// ---------- video: comprime no lib/video.js e guarda ----------
async function processarVideo(armario, caminho, nome, opcoes) {
  const antes = fs.statSync(caminho).size;
  const titulo = (opcoes.titulo || nome).slice(0, 120);
  if (SEGREDO.test(titulo + " " + nome))
    return { nome, tipo: "video", titulo,
      erro: "segredo nao entra no armario" };
  const digital = await impressaoArquivo(caminho);
  const comprimido = await comprimirVideo(caminho, antes);
  try {
    const dados = fs.readFileSync(comprimido.caminho);
    const r = await armario.guardarVideo({
      titulo, titulo_dado: opcoes.titulo || "", fonte: nome,
      etiquetas: opcoes.etiquetas || [], nivel: "so_pai",
      tamanho_antes: antes,
      tamanho_depois: comprimido.tamanho_depois,
      duracao_segundos: comprimido.duracao_segundos,
      impressao_digital: digital, dados,
    });
    return { nome, tipo: "video", titulo: r.video.titulo,
      duplicado: r.duplicado, video_id: r.video.id,
      tamanho_antes: antes,
      tamanho_depois: r.video.tamanho_depois,
      duracao_segundos: r.video.duracao_segundos,
      recado: r.video.titulo + ": video guardado comprimido (" +
        antes + " -> " + r.video.tamanho_depois + " bytes, " +
        r.video.duracao_segundos + "s)" +
        (r.duplicado ? ", duplicado reconhecido" : "") };
  } finally { fs.rmSync(comprimido.caminho, { force: true }); }
}

// ---------- despacho por tipo ----------
async function processarArquivo(armario, caminho, nome, opcoes = {}, dentroZip = false) {
  const ext = path.extname(nome).toLowerCase();
  if (TEXTO_EXT.includes(ext)) {
    const r = await guardarTexto(armario, caminho, nome, opcoes);
    return r.erro
      ? { entrou: [], pulou: [{ nome, motivo: r.erro }] }
      : { entrou: [r], pulou: [] };
  }
  if (IMAGEM_EXT.includes(ext))
    return { entrou: [await processarImagem(armario, caminho, nome, opcoes)], pulou: [] };
  if (ext === ".pdf") return processarPdf(armario, caminho, nome, opcoes);
  if (VIDEO_EXT.includes(ext)) {
    try {
      const r = await processarVideo(armario, caminho, nome, opcoes);
      return r.erro
        ? { entrou: [], pulou: [{ nome, motivo: r.erro }] }
        : { entrou: [r], pulou: [] };
    } catch (erro) {
      return { entrou: [], pulou: [{ nome,
        motivo: erroMongoCheio(erro).message }] };
    }
  }
  if (ext === ".zip" && !dentroZip) return processarZip(armario, caminho, nome, opcoes);
  if (ext === ".zip")
    return { entrou: [], pulou: [{ nome, motivo: "ZIP dentro de ZIP nao desdobro agora" }] };
  return { entrou: [], pulou: [{ nome, motivo: "tipo nao suportado" }] };
}

module.exports = { FATIA_BYTES, iniciarUpload, receberFatia, finalizarUpload, menor };

// Guardar pelo chat 2026-12-30 (pedido do pai): o chat
// reaproveita o mesmo caminho do enviar arquivo. Foto do
// chat guarda comprimida igual imagem solta; video do chat
// sobe em fatias pra area de espera (disco temporario) e so
// entra no armario se o pai pedir pra guardar na conversa.
// Sem pedir, a espera e descartada ou fica pendente por
// pouco tempo pra ele confirmar, sem entrar no Mongo.
function infoUpload(id) {
  const envio = envios.get(id);
  if (!envio) return null;
  return { nome: envio.nome, tamanho: envio.tamanho,
    recebido: envio.recebido };
}
function descartarUpload(id) {
  const envio = envios.get(id);
  if (!envio) return false;
  fs.rmSync(envio.caminho, { force: true });
  envios.delete(id);
  return true;
}
async function finalizarUploadChat(armario, id, opcoes = {}) {
  const envio = envios.get(id);
  if (!envio) return { erro: "envio nao existe, comeca de novo", codigo: 404 };
  if (opcoes.titulo) envio.titulo = String(opcoes.titulo).slice(0, 120);
  if (Array.isArray(opcoes.etiquetas) && opcoes.etiquetas.length)
    envio.etiquetas = opcoes.etiquetas.slice(0, 12)
      .map((e) => String(e).slice(0, 120));
  return finalizarUpload(armario, id);
}
module.exports = {
  ...module.exports,
  guardarImagemComprimida, infoUpload, descartarUpload,
  finalizarUploadChat,
};

// Upload honesto 2026-12-30 (prova do pai): O Pequeno
// Principe (70 paginas, PDF com texto) deu sucesso na
// tela, marcador subiu na tela dele, mas /memoria ao
// vivo ficou documentos 3 e pedacos 707, igual antes.
// Causa achada: a trava de segredo /senha/ casa dentro
// de "deSENHA-me um carneiro", guardarTexto devolveu
// erro, e processarPdf empurrou o erro pra lista
// "entrou" sem conferir: verde falso, nada gravado.
// Conserto so acrescentando (redefinicoes vencem):
// segredo so palavra inteira/contexto de verdade; erro
// de guardar vira "pulou" com motivo; finalizar sem
// nada gravado e erro honesto, nunca ok; sucesso so
// depois de conferir documento + pedacos no banco.
const SEGREDO_DE_VERDADE =
  /(mongodb(\+srv)?:\/\/|\bapi[_-]?key\b|\btoken\s*[:=]|\bsenha\s*[:=]|\bpassword\s*[:=]|\bcookie\s*[:=]|\b(?:senha|password|token|cookie|chave|api[_-]?key)\s+(?:é|e)\s+\S*\d\S*|\bbearer\s+[a-z0-9._-]{8,})/i;
async function guardarTexto(armario, caminho, nome, opcoes,
  textoPronto) {
  const titulo = (opcoes.titulo || nome).slice(0, 120);
  const digital = textoPronto !== undefined
    ? crypto.createHash("sha256").update(textoPronto).digest("hex")
    : await impressaoArquivo(caminho);
  const existente = await armario.documentoPorImpressao(digital);
  if (existente && existente.quantidade_pedacos > 0) {
    const gravados = await armario
      .contarPedacosDocumento(existente.id);
    if (gravados > 0)
      return { nome, tipo: "texto", titulo: existente.titulo,
        duplicado: true, pedacos: gravados,
        recado: "duplicado reconhecido, ja estava no armario com " +
          gravados + " pedacos gravados" };
  }
  if (existente && !existente.quantidade_pedacos)
    await armario.removerDocumento(existente.id);
  let comeco = textoPronto !== undefined
    ? textoPronto.slice(0, 4000) : "";
  if (textoPronto === undefined) {
    const fd = fs.openSync(caminho, "r");
    const buf = Buffer.alloc(8192);
    const lidos = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    comeco = buf.slice(0, lidos).toString("utf8").slice(0, 4000);
  }
  if (SEGREDO_DE_VERDADE.test(titulo + " " + nome + " " + comeco))
    return { nome, tipo: "texto", titulo,
      erro: "segredo nao entra no armario" };
  const doc = armario.novoDocumentoArquivo({
    titulo, fonte: nome, nivel: "so_pai",
    etiquetas: opcoes.etiquetas || [],
    impressao_digital: digital,
  });
  let resto = "", lote = [], totalCaracteres = 0;
  const despejar = async (fim) => {
    while (resto.length >= 2000 || (fim && resto.length > 0)) {
      lote.push(resto.slice(0, 2000));
      resto = resto.slice(2000);
      if (lote.length >= 50) {
        await armario.guardarPedacos(doc, lote); lote = [];
      }
    }
    if (fim && lote.length) {
      await armario.guardarPedacos(doc, lote); lote = [];
    }
  };
  try {
    if (textoPronto !== undefined) {
      totalCaracteres = textoPronto.length;
      resto = textoPronto;
      await despejar(true);
    } else {
      const fluxo = fs.createReadStream(caminho,
        { encoding: "utf8" });
      for await (const parte of fluxo) {
        totalCaracteres += parte.length;
        resto += parte;
        await despejar(false);
      }
      await despejar(true);
    }
  } catch (erro) {
    await armario.apagarPedacosDocumento(doc.id).catch(() => {});
    throw erroMongoCheio(erro);
  }
  if (!totalCaracteres || !doc.quantidade_pedacos) {
    await armario.apagarPedacosDocumento(doc.id).catch(() => {});
    return { nome, tipo: "texto", titulo,
      erro: "arquivo de texto vazio, nada gravado" };
  }
  doc.total_caracteres = totalCaracteres;
  await armario.registrarDocumento(doc);
  // Conferencia no banco antes do verde: documento existe
  // e os pedacos estao la, contaveis.
  const conferido = await armario.documentoPorImpressao(digital);
  const pedacosGravados = await armario
    .contarPedacosDocumento(doc.id);
  if (!conferido || pedacosGravados !== doc.quantidade_pedacos) {
    await armario.apagarPedacosDocumento(doc.id).catch(() => {});
    await armario.removerDocumento(doc.id).catch(() => {});
    return { nome, tipo: "texto", titulo,
      erro: "nao conferiu gravado no banco (documento " +
        (conferido ? "ok" : "ausente") + ", pedacos " +
        pedacosGravados + " de " + doc.quantidade_pedacos +
        "), nada dado como guardado" };
  }
  return { nome, tipo: "texto", titulo, duplicado: false,
    pedacos: pedacosGravados, caracteres: totalCaracteres,
    documento_id: doc.id,
    recado: titulo + ": " + pedacosGravados +
      " pedacos gravados e conferidos, inteiro, sem corte" };
}
async function processarPdf(armario, caminho, nome, opcoes) {
  const pdfjs = require("pdfjs-dist/legacy/build/pdf.js");
  pdfjs.GlobalWorkerOptions.workerSrc =
    require.resolve("pdfjs-dist/legacy/build/pdf.worker.js");
  const { createCanvas, DOMMatrix, ImageData, Path2D } =
    require("@napi-rs/canvas");
  if (!global.DOMMatrix) global.DOMMatrix = DOMMatrix;
  if (!global.ImageData) global.ImageData = ImageData;
  if (!global.Path2D) global.Path2D = Path2D;
  const dados = new Uint8Array(fs.readFileSync(caminho));
  const pastaPdfjs = path.dirname(
    require.resolve("pdfjs-dist/package.json"));
  const fabricaTela = {
    create(largura, altura) {
      const tela = createCanvas(largura, altura);
      return { canvas: tela, context: tela.getContext("2d") };
    },
    reset(telaEContexto, largura, altura) {
      telaEContexto.canvas.width = largura;
      telaEContexto.canvas.height = altura;
    },
    destroy() {},
  };
  const pdf = await pdfjs.getDocument({
    data: dados, disableFontFace: true,
    canvasFactory: fabricaTela,
    standardFontDataUrl: path.join(pastaPdfjs,
      "standard_fonts") + "/",
    cMapUrl: path.join(pastaPdfjs, "cmaps") + "/",
    cMapPacked: true,
  }).promise;
  const textos = [], paginasImagem = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const pagina = await pdf.getPage(n);
    const conteudo = await pagina.getTextContent();
    const texto = conteudo.items.map((i) => i.str)
      .join(" ").trim();
    textos.push(texto);
    if (texto.length < 20) paginasImagem.push(n);
    pagina.cleanup();
  }
  const textoInteiro = textos.filter(Boolean).join("\n\n");
  const entrou = [], pulou = [];
  if (textoInteiro.trim().length >= 20) {
    const r = await guardarTexto(armario, caminho, nome,
      { ...opcoes, titulo: opcoes.titulo || nome },
      textoInteiro);
    if (r.erro) pulou.push({ nome, motivo: r.erro });
    else entrou.push({ ...r, tipo: "pdf-texto",
      paginas: pdf.numPages });
  }
  let imagensGuardadas = 0, duplicadas = 0;
  for (const n of paginasImagem) {
    const pagina = await pdf.getPage(n);
    const base = pagina.getViewport({ scale: 1 });
    const escala = Math.min(1200 / base.width,
      2400 / base.height);
    const vista = pagina.getViewport({ scale: escala });
    const tela = createCanvas(Math.ceil(vista.width),
      Math.ceil(vista.height));
    await pagina.render({
      canvasContext: tela.getContext("2d"), viewport: vista,
    }).promise;
    const png = tela.toBuffer("image/png");
    const r = await guardarImagemComprimida(armario, png, {
      titulo: ((opcoes.titulo || nome) + " - pagina " + n)
        .slice(0, 120),
      titulo_dado: opcoes.titulo
        ? (opcoes.titulo + " - pagina " + n).slice(0, 120) : "",
      fonte: nome,
      etiquetas: opcoes.etiquetas || [],
      origem: "pdf_pagina", pagina: n,
      documento_titulo: opcoes.titulo || nome,
      tamanho_antes: png.length,
    });
    if (r.duplicado) duplicadas += 1;
    else imagensGuardadas += 1;
    pagina.cleanup();
  }
  await pdf.destroy();
  if (paginasImagem.length)
    entrou.push({ nome, tipo: "pdf-imagens", titulo: nome,
      paginas: pdf.numPages,
      imagens: imagensGuardadas, duplicadas,
      recado: nome + ": " + paginasImagem.length +
        " pagina(s) de imagem comprimidas e guardadas" +
        (duplicadas ? " (" + duplicadas +
          " duplicada(s) reconhecida(s))" : "") });
  if (!entrou.length && !pulou.length)
    pulou.push({ nome,
      motivo: "PDF sem texto e sem pagina renderizavel, " +
        "nada inventado, nada gravado" });
  return { entrou, pulou };
}
async function finalizarUpload(armario, id) {
  const envio = envios.get(id);
  if (!envio)
    return { erro: "envio nao existe, comeca de novo",
      codigo: 404 };
  if (processando)
    return { erro: "casa ocupada com outro arquivo pesado, " +
      "tenta de novo ja ja (envio guardado)", codigo: 409 };
  if (envio.tamanho > 0 && envio.recebido !== envio.tamanho)
    return {
      erro: "arquivo incompleto: chegaram " + envio.recebido +
        " de " + envio.tamanho +
        " bytes. Envio guardado, manda o resto.",
      codigo: 400,
    };
  processando = true;
  try {
    const resultado = await processarArquivo(
      armario, envio.caminho, envio.nome, envio);
    const gravados = (resultado.entrou || [])
      .filter((e) => !e.erro);
    if (!gravados.length) {
      const motivos = (resultado.pulou || [])
        .map((p) => p.motivo).join("; ") ||
        "nada entrou no armario";
      return { ok: false, entrou: [], pulou: resultado.pulou,
        erro: "nada foi gravado: " + motivos, codigo: 422 };
    }
    return { ok: true, ...resultado, entrou: gravados };
  } catch (erro) {
    throw erroMongoCheio(erro);
  } finally {
    processando = false;
    fs.rmSync(envio.caminho, { force: true });
    envios.delete(id);
  }
}
module.exports = { FATIA_BYTES, iniciarUpload, receberFatia,
  finalizarUpload, menor, guardarImagemComprimida,
  infoUpload, descartarUpload, finalizarUploadChat };

// Ponte RAG de verdade (2026-12-30): PDF novo guarda
// cada pedaco com o numero da pagina. Livro antigo sem
// pagina marcada, reenviado igual (mesma impressao):
// os pedacos sao regravados COM pagina, exato do PDF,
// sem duplicar o livro no armario. So acrescentando.
async function guardarTextoComPaginas(armario, caminho,
    nome, opcoes, textosPaginas) {
  const titulo = (opcoes.titulo || nome).slice(0, 120);
  const textoInteiro = textosPaginas.filter(Boolean)
    .join("\n\n");
  const digital = crypto.createHash("sha256")
    .update(textoInteiro).digest("hex");
  const existente = await armario.documentoPorImpressao(digital);
  if (existente && existente.paginas_marcadas &&
      existente.quantidade_pedacos > 0) {
    const gravados = await armario
      .contarPedacosDocumento(existente.id);
    if (gravados > 0)
      return { nome, tipo: "texto", titulo: existente.titulo,
        duplicado: true, pedacos: gravados,
        paginas: existente.total_paginas,
        recado: "duplicado reconhecido, ja estava no " +
          "armario com paginas marcadas e " + gravados +
          " pedacos gravados" };
  }
  if (SEGREDO_DE_VERDADE.test(
      titulo + " " + nome + " " + textoInteiro.slice(0, 4000)))
    return { nome, tipo: "texto", titulo,
      erro: "segredo nao entra no armario" };
  const remarcando = !!(existente &&
    existente.quantidade_pedacos > 0);
  if (existente && !existente.quantidade_pedacos)
    await armario.removerDocumento(existente.id);
  const doc = remarcando
    ? { id: existente.id, titulo: existente.titulo,
        nivel: existente.nivel, quantidade_pedacos: 0 }
    : armario.novoDocumentoArquivo({
        titulo, fonte: nome, nivel: "so_pai",
        etiquetas: opcoes.etiquetas || [],
        impressao_digital: digital,
      });
  if (remarcando)
    await armario.apagarPedacosDocumento(doc.id);
  let lote = [], totalCaracteres = 0;
  try {
    for (let n = 0; n < textosPaginas.length; n++) {
      const textoPagina = String(textosPaginas[n] || "");
      totalCaracteres += textoPagina.length;
      for (let i = 0; i < textoPagina.length; i += 2000) {
        lote.push({ texto: textoPagina.slice(i, i + 2000),
          pagina: n + 1 });
        if (lote.length >= 50) {
          await armario.guardarPedacosComPagina(doc, lote);
          lote = [];
        }
      }
    }
    if (lote.length)
      await armario.guardarPedacosComPagina(doc, lote);
  } catch (erro) {
    await armario.apagarPedacosDocumento(doc.id)
      .catch(() => {});
    throw erroMongoCheio(erro);
  }
  if (!totalCaracteres || !doc.quantidade_pedacos) {
    await armario.apagarPedacosDocumento(doc.id)
      .catch(() => {});
    return { nome, tipo: "texto", titulo,
      erro: "PDF sem texto, nada gravado" };
  }
  doc.total_caracteres = totalCaracteres;
  doc.total_paginas = textosPaginas.length;
  doc.paginas_marcadas = true;
  if (remarcando) {
    await armario.atualizarDocumento(doc.id, {
      quantidade_pedacos: doc.quantidade_pedacos,
      total_caracteres: totalCaracteres,
      total_paginas: textosPaginas.length,
      paginas_marcadas: true,
    });
  } else {
    await armario.registrarDocumento(doc);
  }
  const pedacosGravados = await armario
    .contarPedacosDocumento(doc.id);
  if (pedacosGravados !== doc.quantidade_pedacos) {
    await armario.apagarPedacosDocumento(doc.id)
      .catch(() => {});
    if (!remarcando)
      await armario.removerDocumento(doc.id).catch(() => {});
    return { nome, tipo: "texto", titulo,
      erro: "nao conferiu gravado no banco (pedacos " +
        pedacosGravados + " de " + doc.quantidade_pedacos +
        "), nada dado como guardado" };
  }
  return { nome, tipo: "texto", titulo: doc.titulo,
    duplicado: false, pedacos: pedacosGravados,
    caracteres: totalCaracteres,
    paginas: textosPaginas.length, documento_id: doc.id,
    recado: doc.titulo + ": " + pedacosGravados +
      " pedacos gravados e conferidos, " +
      textosPaginas.length + " paginas marcadas, " +
      "inteiro, sem corte" +
      (remarcando
        ? " (reenvio marcou as paginas do livro antigo)"
        : "") };
}
// processarPdf com pagina marcada (redefinicao vence):
// igual ao de cima, mas o texto entra pagina por pagina
// em vez de juntado sem numero.
async function processarPdf(armario, caminho, nome, opcoes) {
  const pdfjs = require("pdfjs-dist/legacy/build/pdf.js");
  pdfjs.GlobalWorkerOptions.workerSrc =
    require.resolve("pdfjs-dist/legacy/build/pdf.worker.js");
  const { createCanvas, DOMMatrix, ImageData, Path2D } =
    require("@napi-rs/canvas");
  if (!global.DOMMatrix) global.DOMMatrix = DOMMatrix;
  if (!global.ImageData) global.ImageData = ImageData;
  if (!global.Path2D) global.Path2D = Path2D;
  const dados = new Uint8Array(fs.readFileSync(caminho));
  const pastaPdfjs = path.dirname(
    require.resolve("pdfjs-dist/package.json"));
  const fabricaTela = {
    create(largura, altura) {
      const tela = createCanvas(largura, altura);
      return { canvas: tela, context: tela.getContext("2d") };
    },
    reset(telaEContexto, largura, altura) {
      telaEContexto.canvas.width = largura;
      telaEContexto.canvas.height = altura;
    },
    destroy() {},
  };
  const pdf = await pdfjs.getDocument({
    data: dados, disableFontFace: true,
    canvasFactory: fabricaTela,
    standardFontDataUrl: path.join(pastaPdfjs,
      "standard_fonts") + "/",
    cMapUrl: path.join(pastaPdfjs, "cmaps") + "/",
    cMapPacked: true,
  }).promise;
  const textos = [], paginasImagem = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const pagina = await pdf.getPage(n);
    const conteudo = await pagina.getTextContent();
    const texto = conteudo.items.map((i) => i.str)
      .join(" ").trim();
    textos.push(texto);
    if (texto.length < 20) paginasImagem.push(n);
    pagina.cleanup();
  }
  const textoInteiro = textos.filter(Boolean).join("\n\n");
  const entrou = [], pulou = [];
  if (textoInteiro.trim().length >= 20) {
    const r = await guardarTextoComPaginas(armario,
      caminho, nome,
      { ...opcoes, titulo: opcoes.titulo || nome }, textos);
    if (r.erro) pulou.push({ nome, motivo: r.erro });
    else entrou.push({ ...r, tipo: "pdf-texto",
      paginas: pdf.numPages });
  }
  let imagensGuardadas = 0, duplicadas = 0;
  for (const n of paginasImagem) {
    const pagina = await pdf.getPage(n);
    const base = pagina.getViewport({ scale: 1 });
    const escala = Math.min(1200 / base.width,
      2400 / base.height);
    const vista = pagina.getViewport({ scale: escala });
    const tela = createCanvas(Math.ceil(vista.width),
      Math.ceil(vista.height));
    await pagina.render({
      canvasContext: tela.getContext("2d"), viewport: vista,
    }).promise;
    const png = tela.toBuffer("image/png");
    const r = await guardarImagemComprimida(armario, png, {
      titulo: ((opcoes.titulo || nome) + " - pagina " + n)
        .slice(0, 120),
      titulo_dado: opcoes.titulo
        ? (opcoes.titulo + " - pagina " + n).slice(0, 120) : "",
      fonte: nome,
      etiquetas: opcoes.etiquetas || [],
      origem: "pdf_pagina", pagina: n,
      documento_titulo: opcoes.titulo || nome,
      tamanho_antes: png.length,
    });
    if (r.duplicado) duplicadas += 1;
    else imagensGuardadas += 1;
    pagina.cleanup();
  }
  await pdf.destroy();
  if (paginasImagem.length)
    entrou.push({ nome, tipo: "pdf-imagens", titulo: nome,
      paginas: pdf.numPages,
      imagens: imagensGuardadas, duplicadas,
      recado: nome + ": " + paginasImagem.length +
        " pagina(s) de imagem comprimidas e guardadas" +
        (duplicadas ? " (" + duplicadas +
          " duplicada(s) reconhecida(s))" : "") });
  if (!entrou.length && !pulou.length)
    pulou.push({ nome,
      motivo: "PDF sem texto e sem pagina renderizavel, " +
        "nada inventado, nada gravado" });
  return { entrou, pulou };
}
module.exports = { ...module.exports,
  guardarTextoComPaginas, processarPdf };

// =================================================
// Codigo solto no armario (2026-12-30, ordem do pai:
// "duas" Gemini + fase ja proposta). .js/.html e afins
// guardam em pedacos igual texto, tambem dentro de ZIP
// (CODIGO_EXT entrou em TEXTO_EXT no topo). Trava certa
// pro codigo: variavel e nome de campo passam
// (process.env.GEMINI_API_KEY, "x-goog-api-key",
// const token = ...), segredo cravado no codigo barra:
// valor entre aspas depois de senha/token/api_key,
// endereco de banco com senha, chave com cara de chave.
// Redefinicao de guardarTexto (a ultima vence), igual
// as anteriores: sucesso so conferido no banco.
// =================================================
const SEGREDO_NO_CODIGO = new RegExp(
  "mongodb(\\+srv)?:\\/\\/[^\\s\"']+:[^\\s\"'@]+@" +
  "|\\bAQ\\.[A-Za-z0-9_-]{20,}" +
  "|\\bAIza[A-Za-z0-9_-]{20,}" +
  "|\\bbearer\\s+[a-z0-9._-]{20,}" +
  "|\\b(senha|password|api[_-]?key|token|cookie)" +
  "\\s*[:=]\\s*[\"'][^\"'\\s]{8,}[\"']", "i");
async function guardarTexto(armario, caminho, nome, opcoes,
  textoPronto) {
  const titulo = (opcoes.titulo || nome).slice(0, 120);
  const ext = path.extname(nome).toLowerCase();
  const ehCodigo = CODIGO_EXT.includes(ext);
  // Codigo: le inteiro pra conferir segredo cravado no
  // arquivo todo, nao so no comeco. Codigo gigante
  // (acima de 5 MB) volta pro caminho em fluxo com a
  // conferencia do comeco, sem fingir que varreu tudo.
  if (ehCodigo && textoPronto === undefined &&
      fs.statSync(caminho).size <= 5 * 1024 * 1024)
    textoPronto = fs.readFileSync(caminho, "utf8");
  const digital = textoPronto !== undefined
    ? crypto.createHash("sha256").update(textoPronto).digest("hex")
    : await impressaoArquivo(caminho);
  const existente = await armario.documentoPorImpressao(digital);
  if (existente && existente.quantidade_pedacos > 0) {
    const gravados = await armario
      .contarPedacosDocumento(existente.id);
    if (gravados > 0)
      return { nome, tipo: "texto", titulo: existente.titulo,
        duplicado: true, pedacos: gravados,
        recado: "duplicado reconhecido, ja estava no armario com " +
          gravados + " pedacos gravados" };
  }
  if (existente && !existente.quantidade_pedacos)
    await armario.removerDocumento(existente.id);
  let comeco = textoPronto !== undefined
    ? textoPronto.slice(0, 4000) : "";
  if (textoPronto === undefined) {
    const fd = fs.openSync(caminho, "r");
    const buf = Buffer.alloc(8192);
    const lidos = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    comeco = buf.slice(0, lidos).toString("utf8").slice(0, 4000);
  }
  const alvoSegredo = ehCodigo && textoPronto !== undefined
    ? titulo + " " + nome + " " + textoPronto
    : titulo + " " + nome + " " + comeco;
  const trava = ehCodigo ? SEGREDO_NO_CODIGO
    : SEGREDO_DE_VERDADE;
  if (trava.test(alvoSegredo))
    return { nome, tipo: "texto", titulo,
      erro: "segredo nao entra no armario" };
  const doc = armario.novoDocumentoArquivo({
    titulo, fonte: nome, nivel: "so_pai",
    etiquetas: opcoes.etiquetas || [],
    impressao_digital: digital,
  });
  let resto = "", lote = [], totalCaracteres = 0;
  const despejar = async (fim) => {
    while (resto.length >= 2000 || (fim && resto.length > 0)) {
      lote.push(resto.slice(0, 2000));
      resto = resto.slice(2000);
      if (lote.length >= 50) {
        await armario.guardarPedacos(doc, lote); lote = [];
      }
    }
    if (fim && lote.length) {
      await armario.guardarPedacos(doc, lote); lote = [];
    }
  };
  try {
    if (textoPronto !== undefined) {
      totalCaracteres = textoPronto.length;
      resto = textoPronto;
      await despejar(true);
    } else {
      const fluxo = fs.createReadStream(caminho,
        { encoding: "utf8" });
      for await (const parte of fluxo) {
        totalCaracteres += parte.length;
        resto += parte;
        await despejar(false);
      }
      await despejar(true);
    }
  } catch (erro) {
    await armario.apagarPedacosDocumento(doc.id).catch(() => {});
    throw erroMongoCheio(erro);
  }
  if (!totalCaracteres || !doc.quantidade_pedacos) {
    await armario.apagarPedacosDocumento(doc.id).catch(() => {});
    return { nome, tipo: "texto", titulo,
      erro: "arquivo de texto vazio, nada gravado" };
  }
  doc.total_caracteres = totalCaracteres;
  await armario.registrarDocumento(doc);
  const conferido = await armario.documentoPorImpressao(digital);
  const pedacosGravados = await armario
    .contarPedacosDocumento(doc.id);
  if (!conferido || pedacosGravados !== doc.quantidade_pedacos) {
    await armario.apagarPedacosDocumento(doc.id).catch(() => {});
    await armario.removerDocumento(doc.id).catch(() => {});
    return { nome, tipo: "texto", titulo,
      erro: "nao conferiu gravado no banco (documento " +
        (conferido ? "ok" : "ausente") + ", pedacos " +
        pedacosGravados + " de " + doc.quantidade_pedacos +
        "), nada dado como guardado" };
  }
  return { nome, tipo: "texto", titulo, duplicado: false,
    pedacos: pedacosGravados, caracteres: totalCaracteres,
    documento_id: doc.id,
    recado: titulo + ": " + pedacosGravados +
      " pedacos gravados e conferidos, inteiro, sem corte" };
}
module.exports = { ...module.exports,
  CODIGO_EXT, guardarTexto, processarArquivo };
