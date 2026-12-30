// Foto do pai do jeito dele: frases reais da prova no Poco.
// "cade teu pai criador manda ai" falhou; com "imagem a foto"
// voltou, mas pelo nome do arquivo. Sem Mongo real.
const path = require("path");
const { spawn } = require("child_process");
const sharp = require("sharp");

const PORTA = 18794;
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
    // 1) foto entra antes sem titulo, so nome de arquivo
    const pngPai = await foto({ r: 200, g: 30, b: 30 });
    const envio = await enviarArquivo("IMG-20261230-WA0038.jpg", pngPai);
    const entrou = (envio.corpo.entrou || [])[0] || {};

    // 2) reenvio com titulo/etiquetas atualiza titulo exibido
    const reenvio = await enviarArquivo("IMG-20261230-WA0038.jpg", pngPai, {
      titulo: "Pai criador mestre Anderson",
      etiquetas: ["pai", "criador", "mestre"],
    });
    const entrou2 = (reenvio.corpo.entrou || [])[0] || {};
    const lista = await chamar("/imagens");
    const ficha = (lista.corpo.imagens || [])
      .find((i) => i.id === entrou.imagem_id) || {};
    prova("reenvio atualiza titulo sem duplicar",
      entrou2.duplicado === true &&
      ficha.titulo === "Pai criador mestre Anderson" &&
      lista.corpo.imagens.length === 1, JSON.stringify(ficha));

    // 3) frase que falhou no Poco agora devolve a foto
    const falhou = await perguntar("cadê teu pai criador manda aí");
    prova("frase que falhou devolve a foto",
      falhou.corpo.imagem && falhou.corpo.imagem.id === entrou.imagem_id,
      JSON.stringify(falhou.corpo));
    prova("resposta chama pelo titulo dado, nao arquivo",
      /Pai Criador Mestre Anderson/.test(falhou.corpo.resposta || "") &&
      !/IMG/.test(falhou.corpo.resposta || "") &&
      (falhou.corpo.documentos_usados || [])
        .join(" ").includes("Pai Criador Mestre Anderson"),
      JSON.stringify(falhou.corpo));
    prova("origem foto_armario pro recado da tela",
      falhou.corpo.origem_resposta === "foto_armario");

    // 4) frase que funcionou continua funcionando
    const funcionou = await perguntar(
      "Cadê a imagem a foto do Anderson do pai manda aí");
    prova("frase que funcionou continua devolvendo",
      funcionou.corpo.imagem &&
      funcionou.corpo.imagem.id === entrou.imagem_id);

    // 5) variacoes do jeito dele, sem palavra foto
    for (const frase of ["cadê a foto do pai", "manda aí a do criador",
      "mostra teu pai", "quero ver o pai criador"]) {
      const r = await perguntar(frase);
      prova("variacao devolve foto: " + frase,
        r.corpo.imagem && r.corpo.imagem.id === entrou.imagem_id,
        JSON.stringify(r.corpo.resposta));
    }

    // 6) pergunta normal sobre o pai nao vira foto
    const quem = await perguntar("quem é teu pai");
    prova("quem e teu pai continua conversa, sem foto",
      !quem.corpo.imagem, JSON.stringify(quem.corpo));

    // 7) contagem nao e roubada pelo pedido de foto
    const conta = await perguntar("quantos livros tu tem pai");
    prova("contagem continua contagem, sem foto",
      !conta.corpo.imagem &&
      conta.corpo.origem_resposta !== "foto_armario",
      JSON.stringify(conta.corpo));

    // 8) copia antiga sem titulo nao ganha da com titulo dado
    const pngVelha = await foto({ r: 30, g: 200, b: 30 });
    await enviarArquivo("IMG-velha.jpg", pngVelha, {
      etiquetas: ["louro"],
    });
    const pngNova = await foto({ r: 30, g: 30, b: 200 });
    const envioNova = await enviarArquivo("IMG-nova.jpg", pngNova, {
      titulo: "Louro do pai",
      etiquetas: ["louro"],
    });
    const nova = (envioNova.corpo.entrou || [])[0] || {};
    const empate = await perguntar("manda a foto do louro");
    prova("copia com titulo dado ganha o empate",
      empate.corpo.imagem && empate.corpo.imagem.id === nova.imagem_id,
      JSON.stringify(empate.corpo));
  } finally {
    servidor.kill();
  }
  console.log("\n" + passaram + " passaram, " + falharam + " falharam");
  process.exit(falharam ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
