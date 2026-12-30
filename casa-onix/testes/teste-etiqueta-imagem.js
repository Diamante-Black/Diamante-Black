// Titulo/etiquetas no enviar arquivo + chat devolve foto pelo nome.
// Sem Mongo real: casa em memoria de teste, imagem de verdade (sharp).
const path = require("path");
const { spawn } = require("child_process");
const sharp = require("sharp");

const PORTA = 18793;
const BASE = "http://127.0.0.1:" + PORTA;
const ADMIN = "chave-admin-teste";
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
async function enviarArquivo(nome, dados, extra = {}) {
  const inicio = await chamar("/arquivo/iniciar", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ nome, tamanho: dados.length, ...extra }),
  });
  const id = inicio.corpo.upload_id, fatia = inicio.corpo.fatia_bytes;
  const total = Math.max(1, Math.ceil(dados.length / fatia));
  for (let n = 0; n < total; n++) {
    const r = await chamar("/arquivo/fatia", {
      method: "POST",
      headers: { "x-upload-id": id, "x-fatia-numero": String(n) },
      body: dados.slice(n * fatia, (n + 1) * fatia),
    });
    if (r.status !== 200) throw new Error("fatia " + n);
  }
  return chamar("/arquivo/finalizar", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ upload_id: id }),
  });
}
async function foto(cor) {
  return sharp({ create: { width: 60, height: 40, channels: 3,
    background: cor } }).png().toBuffer();
}

(async () => {
  const ambiente = { ...process.env, PORT: String(PORTA),
    ONIX_ADMIN_KEY: ADMIN, LIGACAO_TURQUESA_KEY: "chave-ligacao-teste" };
  delete ambiente.MONGODB_URI;
  delete ambiente.CASA_TURQUESA_URL;
  delete ambiente.DIAMANTE_BLACK_KEY;
  const servidor = spawn("node", ["server.js"], {
    cwd: path.join(__dirname, ".."), env: ambiente, stdio: "inherit",
  });
  try {
    for (let i = 0; i < 50; i++) {
      try { if ((await chamar("/health")).status === 200) break; } catch {}
      await new Promise((r) => setTimeout(r, 200));
    }
    // 1) imagem com titulo/etiquetas guarda os dois na ficha
    const pngPai = await foto({ r: 200, g: 30, b: 30 });
    const envio = await enviarArquivo("IMG_2026.jpg", pngPai, {
      titulo: "Pai criador Anderson", etiquetas: ["pai", "criador"],
    });
    const entrou = (envio.corpo.entrou || [])[0] || {};
    prova("imagem entra com titulo dado",
      entrou.titulo === "Pai criador Anderson", JSON.stringify(entrou));
    const lista = await chamar("/imagens");
    const ficha = (lista.corpo.imagens || [])
      .find((i) => i.id === entrou.imagem_id) || {};
    prova("/imagens lista titulo e etiquetas",
      ficha.titulo === "Pai criador Anderson" &&
      JSON.stringify(ficha.etiquetas) === JSON.stringify(["pai", "criador"]),
      JSON.stringify(ficha));

    // 2) chat devolve a foto pedindo do jeito do pai
    const chat = await chamar("/chat", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ pergunta: "manda a foto do seu pai criador" }),
    });
    prova("chat devolve a foto do pai criador",
      chat.corpo.imagem && chat.corpo.imagem.id === entrou.imagem_id,
      JSON.stringify(chat.corpo));
    const chat2 = await chamar("/chat", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ pergunta: "mostra a foto do criador ai filho" }),
    });
    prova("chat acha so pela etiqueta criador",
      chat2.corpo.imagem && chat2.corpo.imagem.id === entrou.imagem_id);

    // 3) sem titulo continua nome do arquivo, sem etiqueta
    const pngOutra = await foto({ r: 30, g: 30, b: 200 });
    const envio2 = await enviarArquivo("sem-nome.png", pngOutra);
    const entrou2 = (envio2.corpo.entrou || [])[0] || {};
    const lista2 = await chamar("/imagens");
    const ficha2 = (lista2.corpo.imagens || [])
      .find((i) => i.id === entrou2.imagem_id) || {};
    prova("sem titulo continua nome do arquivo",
      ficha2.titulo === "sem-nome.png" &&
      JSON.stringify(ficha2.etiquetas) === "[]", JSON.stringify(ficha2));

    // 4) reenvio da mesma foto com etiqueta nova atualiza a ficha
    const reenvio = await enviarArquivo("IMG_2026.jpg", pngPai, {
      titulo: "Pai criador Anderson", etiquetas: ["pai", "criador", "oficial"],
    });
    const entrou3 = (reenvio.corpo.entrou || [])[0] || {};
    const lista3 = await chamar("/imagens");
    const ficha3 = (lista3.corpo.imagens || [])
      .find((i) => i.id === entrou.imagem_id) || {};
    prova("reenvio nao duplica e soma etiqueta",
      entrou3.duplicado === true &&
      (ficha3.etiquetas || []).includes("oficial") &&
      lista3.corpo.imagens.length === 2, JSON.stringify(ficha3));

    // 5) texto com titulo/etiquetas tambem guarda na ficha
    const txt = await enviarArquivo("nota.txt",
      Buffer.from("conteudo da nota do oficial ".repeat(10)), {
        titulo: "Nota do oficial", etiquetas: ["nota"],
      });
    const docs = await chamar("/documentos?nivel=so_pai");
    const doc = (docs.corpo.documentos || [])
      .find((d) => d.titulo === "Nota do oficial") || {};
    prova("texto guarda titulo e etiqueta",
      (doc.etiquetas || []).includes("nota"), JSON.stringify(doc));
  } finally {
    servidor.kill();
  }
  console.log("\n" + passaram + " passaram, " + falharam + " falharam");
  process.exit(falharam ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
