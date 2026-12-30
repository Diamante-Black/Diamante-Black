// Video 2026-12-30: video real comprimido no lib/video.js
// (arquivo separado), guardado com ficha e devolvido no chat
// pela frase do pai, sem roubar foto/cara/contagem.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const sharp = require("sharp");

const PORTA = 18796;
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
async function perguntar(pergunta, chave = ADMIN, nivel) {
  return chamar("/chat", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ pergunta, nivel }),
  }, chave);
}

(async () => {
  // Video real de teste: 12s, 1280x720, taxa alta.
  const caminhoVideo = path.join(os.tmpdir(), "onix-teste-video.mp4");
  execFileSync("ffmpeg", ["-y", "-f", "lavfi",
    "-i", "testsrc2=size=1280x720:rate=30:duration=12",
    "-f", "lavfi", "-i", "sine=frequency=440:duration=12",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-b:v", "4000k",
    "-c:a", "aac", "-shortest", caminhoVideo],
    { stdio: "ignore" });
  const videoOriginal = fs.readFileSync(caminhoVideo);

  const ambiente = { ...process.env, PORT: String(PORTA),
    ONIX_ADMIN_KEY: ADMIN, LIGACAO_TURQUESA_KEY: LIGACAO };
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
    prova("porta de videos sem chave 401",
      (await chamar("/videos", {}, "errada")).status === 401);

    const envio = await enviarArquivo("louro.mp4", videoOriginal, {
      titulo: "Video do Louro voando",
      etiquetas: ["louro", "voando"],
    });
    const entrou = (envio.corpo.entrou || [])[0] || {};
    prova("video entrou comprimido e guardado",
      envio.status === 200 && entrou.tipo === "video" &&
      entrou.video_id && entrou.tamanho_depois > 0,
      JSON.stringify(entrou.recado || envio.corpo));
    prova("comprimiu de verdade (depois bem menor)",
      entrou.tamanho_antes === videoOriginal.length &&
      entrou.tamanho_depois < entrou.tamanho_antes / 3,
      entrou.tamanho_antes + " -> " + entrou.tamanho_depois);
    prova("duracao na ficha", entrou.duracao_segundos >= 11 &&
      entrou.duracao_segundos <= 13,
      String(entrou.duracao_segundos));

    const lista = await chamar("/videos");
    prova("lista de videos com ficha sem dados",
      lista.corpo.videos.length === 1 &&
      lista.corpo.videos[0].titulo === "Video do Louro voando" &&
      !lista.corpo.videos[0].dados_base64);

    const baixado = await fetch(BASE + "/video/" + entrou.video_id, {
      headers: { "x-onix-key": ADMIN } });
    const bytes = Buffer.from(await baixado.arrayBuffer());
    prova("video devolvido e mp4 de verdade",
      baixado.status === 200 &&
      bytes.length === entrou.tamanho_depois &&
      bytes.slice(4, 8).toString() === "ftyp");
    const faixa = await fetch(BASE + "/video/" + entrou.video_id, {
      headers: { "x-onix-key": ADMIN, range: "bytes=0-99" } });
    prova("Range pro player 206",
      faixa.status === 206 &&
      (await faixa.arrayBuffer()).byteLength === 100);
    prova("video sem chave 401",
      (await fetch(BASE + "/video/" + entrou.video_id)).status === 401);

    const pedido1 = await perguntar("manda o vídeo do louro");
    prova("chat devolve pela frase do pai",
      pedido1.corpo.origem_resposta === "video_armario" &&
      pedido1.corpo.video.id === entrou.video_id,
      pedido1.corpo.resposta);
    const pedido2 = await perguntar("cadê o vídeo voando aí");
    prova("chat devolve por etiqueta",
      pedido2.corpo.origem_resposta === "video_armario" &&
      pedido2.corpo.video.id === entrou.video_id);
    const naoTem = await perguntar("manda o vídeo do cachorro");
    prova("video que nao tem: honesto, sem inventar",
      naoTem.corpo.origem_resposta === "video_nao_achado" &&
      !naoTem.corpo.video);

    const duplicado = await enviarArquivo("louro.mp4", videoOriginal, {
      titulo: "Video do Louro voando", etiquetas: ["louro"],
    });
    prova("duplicado reconhecido",
      ((duplicado.corpo.entrou || [])[0] || {}).duplicado === true &&
      (await chamar("/videos")).corpo.videos.length === 1);

    const familia = await perguntar(
      "manda o vídeo do louro", LIGACAO, "familia");
    prova("nivel familia nao puxa video so-pai",
      familia.corpo.origem_resposta === "video_nao_achado");
    const paiPelaCasa = await perguntar(
      "manda o vídeo do louro", LIGACAO, "so_pai");
    prova("ligacao so_pai pega (item 4)",
      paiPelaCasa.corpo.origem_resposta === "video_armario");

    const estranho = await enviarArquivo(
      "musica.mp3", Buffer.from("nao e video"));
    prova("tipo estranho continua pulando avisando",
      (estranho.corpo.pulou || []).length === 1 &&
      /nao suportado/.test(estranho.corpo.pulou[0].motivo));
    const falso = await enviarArquivo(
      "falso.mp4", Buffer.from("texto disfarcado de video"));
    prova("mp4 falso falha honesto, nada guardado",
      (falso.corpo.pulou || []).length === 1 &&
      (await chamar("/videos")).corpo.videos.length === 1,
      JSON.stringify(falso.corpo.pulou));

    // Nao rouba o que ja funcionava.
    const pngPai = await sharp({ create: { width: 60, height: 40,
      channels: 3, background: { r: 200, g: 30, b: 30 } } })
      .png().toBuffer();
    await enviarArquivo("IMG-pai.jpg", pngPai, {
      titulo: "Pai criador mestre Anderson",
      etiquetas: ["pai", "criador"],
    });
    const fotoPai = await perguntar("cadê teu pai manda aí");
    prova("foto do pai continua foto do pai",
      fotoPai.corpo.origem_resposta === "foto_armario" &&
      !!fotoPai.corpo.imagem);
    const cara = await perguntar("Diamante Black, como vc é");
    prova("cara dele continua cara dele",
      cara.corpo.origem_resposta === "cara_diamante_black");
    const contagem = await perguntar("quantos livros tu tem");
    prova("contagem nao vira video",
      contagem.corpo.origem_resposta !== "video_armario" &&
      !contagem.corpo.video);

    const pagina = await (await fetch(BASE + "/")).text();
    prova("tela com player, accept de video e comentario curto do pai",
      pagina.includes('id="chat-video"') &&
      pagina.includes(".mp4") && pagina.includes("vídeos até 5 minutos, imagens só") && !pagina.includes("512 MB"));
  } finally {
    servidor.kill();
    fs.rmSync(caminhoVideo, { force: true });
  }
  console.log("\n" + passaram + " passaram, " + falharam + " falharam");
  process.exit(falharam ? 1 : 0);
})();
