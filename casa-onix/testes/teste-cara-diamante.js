// Cara do Diamante Black: frases reais do pai devolvem a
// foto dele; quem e voce, foto do pai e contagem nao mudam.
const path = require("path");
const { spawn } = require("child_process");
const sharp = require("sharp");

const PORTA = 18795;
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
async function perguntar(pergunta) {
  return chamar("/chat", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ pergunta }),
  });
}
function ehCara(corpo) {
  return corpo.origem_resposta === "cara_diamante_black" &&
    corpo.imagem && corpo.imagem.url === "/cara-diamante-black.png" &&
    /Sou eu, pai/.test(corpo.resposta || "") &&
    !/arm[aá]rio/i.test(corpo.resposta || "");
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
    // foto do pai no armario, pra provar que nao confunde
    const pngPai = await sharp({ create: { width: 60, height: 40,
      channels: 3, background: { r: 200, g: 30, b: 30 } } })
      .png().toBuffer();
    const envio = await enviarArquivo("IMG-pai.jpg", pngPai, {
      titulo: "Pai criador mestre Anderson",
      etiquetas: ["pai", "criador", "mestre"],
    });
    const idPai = ((envio.corpo.entrou || [])[0] || {}).imagem_id;

    // frases do pai pedindo a cara dele
    for (const frase of [
      "Diamante Black, como vc é",
      "como vc é",
      "manda uma foto sua",
      "manda foto sua aí",
      "cadê sua foto",
      "mostra sua cara",
      "manda a foto dele",
    ]) {
      const r = await perguntar(frase);
      prova("devolve a cara dele: " + frase, ehCara(r.corpo),
        JSON.stringify(r.corpo.resposta));
    }

    // nao rouba conversa normal
    const quem = await perguntar("quem é você");
    prova("quem e voce continua conversa, sem foto",
      !quem.corpo.imagem, JSON.stringify(quem.corpo.resposta));
    const comoEsta = await perguntar("como vc está");
    prova("como vc esta nao vira foto",
      !comoEsta.corpo.imagem, JSON.stringify(comoEsta.corpo.resposta));

    // foto do pai continua foto do pai
    const pai = await perguntar("cadê teu pai manda aí");
    prova("cade teu pai devolve foto do pai, nao a cara dele",
      pai.corpo.imagem && pai.corpo.imagem.id === idPai &&
      pai.corpo.origem_resposta === "foto_armario",
      JSON.stringify(pai.corpo));

    // contagem intacta
    const conta = await perguntar("quantos livros tu tem");
    prova("contagem continua contagem, sem foto",
      !conta.corpo.imagem &&
      conta.corpo.origem_resposta !== "cara_diamante_black",
      JSON.stringify(conta.corpo.resposta));

    // rota da cara: PNG de verdade, GET e HEAD
    const get = await fetch(BASE + "/cara-diamante-black.png");
    const bytes = Buffer.from(await get.arrayBuffer());
    prova("GET /cara-diamante-black.png 200 PNG",
      get.status === 200 &&
      bytes.slice(1, 4).toString() === "PNG" && bytes.length > 50000,
      bytes.length + " bytes");
    const head = await fetch(BASE + "/cara-diamante-black.png",
      { method: "HEAD" });
    prova("HEAD /cara-diamante-black.png 200", head.status === 200);

    // tela mostra imagem por url e recado da cara
    const pagina = await (await fetch(BASE + "/")).text();
    prova("tela com recado cara do Diamante Black e imagem.url",
      pagina.includes("cara do Diamante Black") &&
      pagina.includes("d.imagem.url"));
  } finally {
    servidor.kill();
  }
  console.log("\n" + passaram + " passaram, " + falharam + " falharam");
  process.exit(falharam ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
