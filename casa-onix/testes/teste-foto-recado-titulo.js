// Print do pai 2026-12-30: "cade teu pai manda ai" devolveu
// a foto certa, mas embaixo dizia "ainda sem cerebro ligado
// aqui" e o titulo veio cortado no meio da palavra
// ("...Black Ande", teto de etiqueta de 40). Sem Mongo real.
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
  return { status: r.status, corpo, cabecalhos: r.headers };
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
async function perguntar(pergunta) {
  return chamar("/chat", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ pergunta }),
  });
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
    // 1) nome dado como etiqueta unica, maior que 40 caracteres:
    // era o teto que cortava Anderson no meio da palavra
    const nomeDado = "Pai Criador Meste do Diamante Black Anderson";
    const pngPai = await foto({ r: 200, g: 30, b: 30 });
    const envio = await enviarArquivo("IMG-20261230-WA0038.jpg", pngPai, {
      etiquetas: [nomeDado],
    });
    const entrou = (envio.corpo.entrou || [])[0] || {};
    const lista = await chamar("/imagens");
    const ficha = (lista.corpo.imagens || [])
      .find((i) => i.id === entrou.imagem_id) || {};
    prova("etiqueta com nome inteiro nao corta em 40",
      (ficha.etiquetas || []).includes(nomeDado),
      JSON.stringify(ficha.etiquetas));

    // 2) frase exata do print: foto certa, titulo inteiro,
    // origem foto_armario pro recado da tela
    const r = await perguntar("cadê teu pai manda aí");
    prova("frase do print devolve a foto",
      r.corpo.imagem && r.corpo.imagem.id === entrou.imagem_id,
      JSON.stringify(r.corpo));
    prova("legenda sem armario, titulo inteiro na ficha",
      !/arm[aá]rio|Ande\b/.test(r.corpo.resposta || "") &&
      (r.corpo.documentos_usados || []).join(" ").includes(nomeDado),
      JSON.stringify(r.corpo.resposta));
    prova("origem foto_armario, nunca cerebro desligado",
      r.corpo.origem_resposta === "foto_armario" &&
      !/sem cérebro/i.test(r.corpo.resposta || ""));

    // 3) titulo longo dado no campo titulo cabe inteiro (teto 120)
    const tituloLongo = "Pai criador mestre Anderson oficial da Diamante " +
      "Black em Muritiba na Bahia com a regata vermelha do ACG";
    const png2 = await foto({ r: 30, g: 30, b: 200 });
    const envio2 = await enviarArquivo("IMG-longo.jpg", png2, {
      titulo: tituloLongo, etiquetas: ["oficial"],
    });
    const entrou2 = (envio2.corpo.entrou || [])[0] || {};
    const lista2 = await chamar("/imagens");
    const ficha2 = (lista2.corpo.imagens || [])
      .find((i) => i.id === entrou2.imagem_id) || {};
    prova("titulo longo cabe inteiro na ficha",
      ficha2.titulo === tituloLongo, JSON.stringify(ficha2.titulo));

    // 4) tela: recado de imagem guardada nao depende so da
    // origem, e pagina vai sem cache pro Poco nao ficar com
    // tela velha depois do deploy
    const pagina = await chamar("/");
    prova("pagina sem cache (no-store)",
      /no-store/.test(pagina.cabecalhos.get("cache-control") || ""));
    prova("tela marca foto do armario quando vem imagem",
      String(pagina.corpo).includes("d.imagem?'foto do armário'"));
  } finally {
    servidor.kill();
  }
  console.log("\n" + passaram + " passaram, " + falharam + " falharam");
  process.exit(falharam ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
