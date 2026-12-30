// Prova local do item 2, sem Mongo real: sobe a casa em memoria de teste
// e manda arquivo de verdade em fatias. Fixtures so em /tmp.
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");
const sharp = require("sharp");

const PORTA = 18787;
const BASE = "http://127.0.0.1:" + PORTA;
const ADMIN = "chave-admin-teste";
const LIGACAO = "chave-ligacao-teste";
let passaram = 0, falharam = 0;
function prova(nome, condicao, detalhe = "") {
  if (condicao) { passaram++; console.log("OK  ", nome, detalhe); }
  else { falharam++; console.log("FALHOU", nome, detalhe); }
}
async function chamar(rota, opcoes = {}, chave = ADMIN) {
  const r = await fetch(BASE + rota, {
    ...opcoes, headers: { "x-onix-key": chave, ...(opcoes.headers || {}) },
  });
  const texto = await r.text();
  let corpo; try { corpo = JSON.parse(texto); } catch { corpo = texto; }
  return { status: r.status, corpo };
}
async function enviarArquivo(nome, dados, { foraDeOrdem = false } = {}) {
  const inicio = await chamar("/arquivo/iniciar", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ nome, tamanho: dados.length }),
  });
  const id = inicio.corpo.upload_id, fatia = inicio.corpo.fatia_bytes;
  const total = Math.max(1, Math.ceil(dados.length / fatia));
  let ordem = null;
  if (foraDeOrdem && total > 1) {
    ordem = await chamar("/arquivo/fatia", {
      method: "POST",
      headers: { "x-upload-id": id, "x-fatia-numero": "1" },
      body: dados.slice(fatia, fatia * 2),
    });
  }
  for (let n = 0; n < total; n++) {
    const r = await chamar("/arquivo/fatia", {
      method: "POST",
      headers: { "x-upload-id": id, "x-fatia-numero": String(n) },
      body: dados.slice(n * fatia, (n + 1) * fatia),
    });
    if (r.status !== 200) throw new Error("fatia " + n + ": " + JSON.stringify(r.corpo));
  }
  const fim = await chamar("/arquivo/finalizar", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ upload_id: id }),
  });
  return { ...fim, ordem, fatias: total };
}
async function buscar(pergunta) {
  const r = await chamar("/buscar", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ pergunta, nivel: "so_pai" }),
  });
  return r.corpo.achados || [];
}
// PDF minimo de verdade, com xref calculado.
function montarPdf(objetos) {
  let pdf = "%PDF-1.4\n";
  const posicoes = [];
  objetos.forEach((corpo, i) => {
    posicoes.push(Buffer.byteLength(pdf, "latin1"));
    pdf += (i + 1) + " 0 obj\n" + corpo + "\nendobj\n";
  });
  const inicioXref = Buffer.byteLength(pdf, "latin1");
  pdf += "xref\n0 " + (objetos.length + 1) + "\n0000000000 65535 f \n";
  for (const p of posicoes) pdf += String(p).padStart(10, "0") + " 00000 n \n";
  pdf += "trailer\n<< /Size " + (objetos.length + 1) + " /Root 1 0 R >>\n" +
    "startxref\n" + inicioXref + "\n%%EOF";
  return Buffer.from(pdf, "latin1");
}
function pdfTexto(frase) {
  const conteudo = "BT /F1 24 Tf 72 720 Td (" + frase + ") Tj ET";
  return montarPdf([
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] " +
      "/Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    "<< /Length " + conteudo.length + " >>\nstream\n" + conteudo + "\nendstream",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ]);
}
function pdfImagem(jpeg, largura, altura) {
  const conteudo = "q 612 0 0 792 0 0 cm /Im1 Do Q";
  const cabeca = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] " +
      "/Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> >> >>",
    "<< /Length " + conteudo.length + " >>\nstream\n" + conteudo + "\nendstream",
  ];
  let pdf = "%PDF-1.4\n";
  const posicoes = [];
  cabeca.forEach((corpo, i) => {
    posicoes.push(Buffer.byteLength(pdf, "latin1"));
    pdf += (i + 1) + " 0 obj\n" + corpo + "\nendobj\n";
  });
  posicoes.push(Buffer.byteLength(pdf, "latin1"));
  const antes = Buffer.from(pdf +
    "5 0 obj\n<< /Type /XObject /Subtype /Image /Width " + largura +
    " /Height " + altura + " /ColorSpace /DeviceRGB /BitsPerComponent 8 " +
    "/Filter /DCTDecode /Length " + jpeg.length + " >>\nstream\n", "latin1");
  const depoisTexto = "\nendstream\nendobj\n";
  const inicioXref = antes.length + jpeg.length + Buffer.byteLength(depoisTexto);
  let fim = depoisTexto + "xref\n0 6\n0000000000 65535 f \n";
  for (const p of posicoes) fim += String(p).padStart(10, "0") + " 00000 n \n";
  fim += "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + inicioXref + "\n%%EOF";
  return Buffer.concat([antes, jpeg, Buffer.from(fim, "latin1")]);
}
// ZIP sem compressao, montado na mao (so para o teste).
const TABELA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = TABELA_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function montarZip(entradas) {
  const locais = [], centrais = [];
  let deslocamento = 0;
  for (const { nome, dados } of entradas) {
    const nomeBuf = Buffer.from(nome), crc = crc32(dados);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(dados.length, 18);
    local.writeUInt32LE(dados.length, 22); local.writeUInt16LE(nomeBuf.length, 26);
    locais.push(local, nomeBuf, dados);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6); central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(dados.length, 20); central.writeUInt32LE(dados.length, 24);
    central.writeUInt16LE(nomeBuf.length, 28); central.writeUInt32LE(deslocamento, 42);
    centrais.push(central, nomeBuf);
    deslocamento += 30 + nomeBuf.length + dados.length;
  }
  const tamanhoCentral = centrais.reduce((s, b) => s + b.length, 0);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0);
  fim.writeUInt16LE(entradas.length, 8); fim.writeUInt16LE(entradas.length, 10);
  fim.writeUInt32LE(tamanhoCentral, 12); fim.writeUInt32LE(deslocamento, 16);
  return Buffer.concat([...locais, ...centrais, fim]);
}

async function principal() {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "onix-teste-arquivo-"));
  const ambiente = { ...process.env, PORT: String(PORTA),
    ONIX_ADMIN_KEY: ADMIN, LIGACAO_TURQUESA_KEY: LIGACAO };
  delete ambiente.MONGODB_URI;
  const servidor = spawn("node", ["server.js"], {
    cwd: path.join(__dirname, ".."), env: ambiente, stdio: "inherit",
  });
  try {
    for (let i = 0; i < 50; i++) {
      try { if ((await fetch(BASE + "/health")).ok) break; } catch {}
      await new Promise((r) => setTimeout(r, 200));
    }
    const semChave = await chamar("/arquivo/iniciar", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ nome: "x.txt", tamanho: 1 }),
    }, "errada");
    prova("porta de arquivo sem chave responde 401", semChave.status === 401);

    // TXT grande, mais de 2 MB, em fatias, com fatia fora de ordem antes.
    const fraseFim = "zebra roxa do farol aceso guardou o segredo do rio";
    const linha = "O rio corre calmo entre as pedras da margem verde. ";
    let texto = "";
    while (texto.length < 2_200_000) texto += linha;
    texto += "\n" + fraseFim + "\n";
    const txt = await enviarArquivo("livro-grande.txt", Buffer.from(texto),
      { foraDeOrdem: true });
    prova("fatia fora de ordem = 409 honesto sem apagar o que chegou",
      txt.ordem.status === 409 && /fora de ordem/.test(txt.ordem.corpo.erro));
    const entradaTxt = (txt.corpo.entrou || [])[0] || {};
    prova("TXT maior que 2 MB entrou inteiro em fatias",
      txt.status === 200 && entradaTxt.pedacos > 1000,
      "(" + txt.fatias + " fatias, " + entradaTxt.pedacos + " pedacos)");
    const achadoFim = await buscar("zebra roxa farol aceso");
    prova("busca acha o fim do TXT grande",
      achadoFim.some((a) => a.trecho.includes("zebra roxa")));

    // PDF com texto.
    const pdf = await enviarArquivo("documento.pdf",
      pdfTexto("O guardiao do portal azul abriu a porta de pedra"));
    const entradaPdf = (pdf.corpo.entrou || [])[0] || {};
    prova("PDF com texto extraido e guardado em pedacos",
      entradaPdf.tipo === "pdf-texto" && entradaPdf.pedacos >= 1,
      "(" + entradaPdf.pedacos + " pedaco(s))");
    const achadoPdf = await buscar("guardiao portal azul pedra");
    prova("texto do PDF fica buscavel",
      achadoPdf.some((a) => a.trecho.includes("guardiao")));

    // Imagem solta grande, comprimida e devolvida.
    const ruido = crypto.randomBytes(2400 * 1600 * 3);
    const png = await sharp(ruido, { raw: { width: 2400, height: 1600, channels: 3 } })
      .png().toBuffer();
    const img = await enviarArquivo("foto-grande.png", png);
    const entradaImg = (img.corpo.entrou || [])[0] || {};
    prova("imagem solta comprimida menor que a original",
      entradaImg.tipo === "imagem" && entradaImg.tamanho_depois < png.length,
      "(" + png.length + " -> " + entradaImg.tamanho_depois + " bytes)");
    const lista = await chamar("/imagens");
    const ficha = (lista.corpo.imagens || []).find((i) => i.id === entradaImg.imagem_id);
    prova("lista de imagens traz ficha sem os dados",
      !!ficha && !("dados_base64" in ficha) && ficha.nivel === "so_pai");
    const foto = await fetch(BASE + "/imagem/" + entradaImg.imagem_id,
      { headers: { "x-onix-key": ADMIN } });
    const bytesFoto = Buffer.from(await foto.arrayBuffer());
    prova("imagem devolvida em JPEG de verdade",
      foto.status === 200 && bytesFoto[0] === 0xff && bytesFoto[1] === 0xd8 &&
      bytesFoto.length === entradaImg.tamanho_depois);
    const listaLigacao = await chamar("/imagens", {}, LIGACAO);
    prova("ligacao rebaixada nao ve imagem so-pai",
      (listaLigacao.corpo.imagens || []).length === 0);
    const repetida = await enviarArquivo("foto-grande.png", png);
    prova("imagem duplicada reconhecida",
      ((repetida.corpo.entrou || [])[0] || {}).duplicado === true);

    // PDF so imagem: pagina comprimida e devolvida.
    const jpegPagina = await sharp({
      create: { width: 900, height: 1200, channels: 3,
        background: { r: 30, g: 90, b: 160 } },
    }).jpeg({ quality: 92 }).toBuffer();
    const pdfImg = await enviarArquivo("escaneado.pdf",
      pdfImagem(jpegPagina, 900, 1200));
    const entradaPaginas = (pdfImg.corpo.entrou || [])
      .find((e) => e.tipo === "pdf-imagens") || {};
    prova("PDF de imagem guarda a pagina comprimida",
      entradaPaginas.imagens === 1, "(" + JSON.stringify(entradaPaginas) + ")");
    const lista2 = await chamar("/imagens");
    const pagina = (lista2.corpo.imagens || [])
      .find((i) => i.origem === "pdf_pagina" && i.pagina === 1);
    prova("ficha da pagina diz documento, pagina e nivel",
      !!pagina && pagina.documento_titulo === "escaneado.pdf" &&
      pagina.nivel === "so_pai" && pagina.tamanho_depois > 0);
    const fotoPagina = await fetch(BASE + "/imagem/" + pagina.id,
      { headers: { "x-onix-key": ADMIN } });
    const bytesPagina = Buffer.from(await fotoPagina.arrayBuffer());
    prova("pagina do PDF devolvida em JPEG",
      fotoPagina.status === 200 && bytesPagina[0] === 0xff && bytesPagina[1] === 0xd8);

    // ZIP com txt + pdf + mp3 pulado + zip dentro de zip avisado.
    const zip = montarZip([
      { nome: "capitulo.txt", dados: Buffer.from("A ponte de madeira cruzava o vale silencioso.") },
      { nome: "outro.pdf", dados: pdfTexto("A torre branca vigiava a estrada do norte") },
      { nome: "musica.mp3", dados: Buffer.from("nao e audio de verdade") },
      { nome: "dentro.zip", dados: montarZip([{ nome: "x.txt", dados: Buffer.from("oi") }]) },
    ]);
    fs.writeFileSync(path.join(pasta, "pacote.zip"), zip);
    const zipR = await enviarArquivo("pacote.zip", zip);
    const entrouZip = zipR.corpo.entrou || [], pulouZip = zipR.corpo.pulou || [];
    prova("ZIP desdobra txt e pdf, cada um documento",
      entrouZip.length === 2, "(" + entrouZip.map((e) => e.nome).join(", ") + ")");
    prova("ZIP pula mp3 e zip-dentro-de-zip avisando o nome",
      pulouZip.some((p) => p.nome === "musica.mp3") &&
      pulouZip.some((p) => p.nome === "dentro.zip" && /ZIP dentro de ZIP/.test(p.motivo)),
      "(" + pulouZip.map((p) => p.nome).join(", ") + ")");
    const achadoZip = await buscar("ponte madeira vale silencioso");
    prova("texto de dentro do ZIP fica buscavel", achadoZip.length > 0);

    const estado = await chamar("/estado");
    prova("estado conta documentos, pedacos e imagens",
      estado.corpo.documentos >= 4 && estado.corpo.pedacos > 1000 &&
      estado.corpo.imagens === 2, JSON.stringify(estado.corpo));
  } finally {
    servidor.kill();
    fs.rmSync(pasta, { recursive: true, force: true });
  }
  console.log("\n" + passaram + "/" + (passaram + falharam) + " provas passaram");
  if (falharam) process.exit(1);
}
principal().catch((erro) => { console.error("FALHOU geral:", erro.message); process.exit(1); });
