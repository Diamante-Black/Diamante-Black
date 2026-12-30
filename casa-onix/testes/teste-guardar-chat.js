// Guardar foto/video pelo chat 2026-12-30 (pedido do pai):
// foto pedindo guarda comprimida e acha depois; foto sem
// pedir nao guarda; video sem pedir e reconhecido honesto
// e so guarda no "guarda" seguinte; video pedindo direto
// guarda e devolve player; teto de duracao falha honesta;
// historico so com marca, sem midia; sem chave 401.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const sharp = require("sharp");

const PORTA = 18797;
const BASE = "http://127.0.0.1:" + PORTA;
const ADMIN = "chave-admin-teste";
let passaram = 0, falharam = 0;
function prova(nome, condicao, detalhe = "") {
  if (condicao) { passaram++; console.log("OK  ", nome, detalhe); }
  else { falharam++; console.log("FALHOU", nome, detalhe); }
}
async function chamar(rota, opcoes = {}, chave = ADMIN) {
  const r = await fetch(BASE + rota, {
    ...opcoes, headers: { "x-onix-key": chave, connection: "close",
      ...(opcoes.headers || {}) },
  });
  const texto = await r.text();
  let corpo; try { corpo = JSON.parse(texto); } catch { corpo = texto; }
  return { status: r.status, corpo, cabecalhos: r.headers };
}
function post(rota, corpo, chave) {
  return chamar(rota, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify(corpo),
  }, chave);
}
async function subirVideo(nome, dados) {
  const inicio = await post("/arquivo/iniciar",
    { nome, tamanho: dados.length, titulo: "", etiquetas: ["video", "chat"] });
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
  return { upload_id: id, nome };
}
async function fotoDataUri(cor) {
  const jpeg = await sharp({
    create: { width: 640, height: 480, channels: 3, background: cor },
  }).jpeg().toBuffer();
  return "data:image/jpeg;base64," + jpeg.toString("base64");
}
function gerarVideo(nome, segundos, largura = 320, altura = 240) {
  const caminho = path.join(os.tmpdir(), nome);
  execFileSync("ffmpeg", ["-y", "-f", "lavfi",
    "-i", "testsrc2=size=" + largura + "x" + altura +
      ":rate=15:duration=" + segundos,
    "-f", "lavfi", "-i", "sine=frequency=330:duration=" + segundos,
    "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-shortest", caminho], { stdio: "ignore" });
  return fs.readFileSync(caminho);
}

(async () => {
  const ambiente = { ...process.env, PORT: String(PORTA),
    ONIX_ADMIN_KEY: ADMIN, LIGACAO_TURQUESA_KEY: "chave-ligacao-teste" };
  delete ambiente.MONGODB_URI;
  delete ambiente.CASA_TURQUESA_URL;
  delete ambiente.DIAMANTE_BLACK_KEY;
  const servidor = spawn("node", ["server.js"], {
    cwd: path.join(__dirname, ".."), env: ambiente,
    stdio: ["ignore", "pipe", "inherit"],
  });
  try {
    for (let i = 0; i < 50; i++) {
      try {
        const r = await fetch(BASE + "/health");
        if (r.ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 200));
    }

    // 1) Foto pedindo pra guardar, com nome do pedido.
    const foto1 = await fotoDataUri({ r: 20, g: 180, b: 60 });
    const g1 = await post("/chat", { nivel: "so_pai", foto: foto1,
      pergunta: "guarda essa foto com nome Louro do pai" });
    prova("foto pedindo guarda e confirma com titulo",
      g1.status === 200 && g1.corpo.guardado &&
      g1.corpo.guardado.tipo === "foto" &&
      /Louro do pai/.test(g1.corpo.guardado.titulo) &&
      /Guardei no armário/.test(g1.corpo.resposta),
      JSON.stringify(g1.corpo.guardado || g1.corpo));
    const imagens1 = await chamar("/imagens?nivel=so_pai");
    prova("foto guardada aparece no armario nivel so_pai",
      imagens1.corpo.imagens.length === 1 &&
      imagens1.corpo.imagens[0].nivel === "so_pai" &&
      (imagens1.corpo.imagens[0].etiquetas || []).includes("foto"));
    const pedeFoto = await post("/chat", { nivel: "so_pai",
      pergunta: "manda a foto do louro ai" });
    prova("depois acha a foto guardada pelo chat",
      !!(pedeFoto.corpo.imagem && pedeFoto.corpo.imagem.id));

    // 2) Foto sem pedir nao guarda.
    const foto2 = await fotoDataUri({ r: 200, g: 40, b: 40 });
    const g2 = await post("/chat", { nivel: "so_pai", foto: foto2,
      pergunta: "o que vc ve nessa foto filho" });
    const imagens2 = await chamar("/imagens?nivel=so_pai");
    prova("foto sem pedir nao guarda",
      !g2.corpo.guardado && imagens2.corpo.imagens.length === 1);

    // 3) Video sem pedir: reconhece honesto, nao guarda;
    //    "guarda" na mensagem seguinte guarda e devolve.
    const video1 = gerarVideo("onix-chat-video1.mp4", 3);
    const anexo1 = await subirVideo("louro-cantando.mp4", video1);
    const v1 = await post("/chat", { nivel: "so_pai",
      pergunta: "olha esse video ai", anexo_video: anexo1 });
    const videos1 = await chamar("/videos?nivel=so_pai");
    prova("video sem pedir reconhecido honesto sem guardar",
      /Recebi o vídeo/.test(v1.corpo.resposta) &&
      /Não assisti/.test(v1.corpo.resposta) &&
      videos1.corpo.videos.length === 0);
    const v2 = await post("/chat", { nivel: "so_pai",
      pergunta: "guarda com nome Louro cantando" });
    const videos2 = await chamar("/videos?nivel=so_pai");
    prova("guarda depois guarda o video pendente comprimido",
      v2.corpo.guardado && v2.corpo.guardado.tipo === "video" &&
      /Louro cantando/.test(v2.corpo.guardado.titulo) &&
      videos2.corpo.videos.length === 1 &&
      (videos2.corpo.videos[0].etiquetas || []).includes("video"),
      JSON.stringify(v2.corpo.guardado || v2.corpo.resposta));
    const player = await chamar("/video/" + v2.corpo.video.id);
    prova("video guardado volta pro player",
      player.status === 200 &&
      String(player.cabecalhos.get("content-type")).includes("video/mp4"));

    // 4) Video pedindo direto na mesma mensagem.
    const video2 = gerarVideo("onix-chat-video2.mp4", 2, 240, 320);
    const anexo2 = await subirVideo("diamante-girando.mp4", video2);
    const v3 = await post("/chat", { nivel: "so_pai",
      pergunta: "salva esse video ai pra mim", anexo_video: anexo2 });
    const videos3 = await chamar("/videos?nivel=so_pai");
    prova("video pedindo direto guarda e confirma",
      v3.corpo.guardado && v3.corpo.guardado.tipo === "video" &&
      /Guardei no armário/.test(v3.corpo.resposta) &&
      videos3.corpo.videos.length === 2);

    // 5) Teto estourado: video com mais de 5 minutos.
    const longo = gerarVideo("onix-chat-longo.mp4", 310, 160, 90);
    const anexo3 = await subirVideo("video-longo.mp4", longo);
    const v4 = await post("/chat", { nivel: "so_pai",
      pergunta: "guarda esse video", anexo_video: anexo3 });
    const videos4 = await chamar("/videos?nivel=so_pai");
    prova("teto de 5 minutos falha honesta sem guardar",
      /Não consegui guardar/.test(v4.corpo.resposta) &&
      /5 minutos/.test(v4.corpo.resposta) &&
      videos4.corpo.videos.length === 2,
      v4.corpo.resposta);

    // 6) Historico so com marca, sem midia repetida.
    const historico = await chamar("/historico?nivel=so_pai");
    const textoHist = JSON.stringify(historico.corpo);
    prova("historico com marca [foto]/[video] e sem base64",
      textoHist.includes("[foto]") && textoHist.includes("[video]") &&
      !textoHist.includes("data:image") &&
      !textoHist.includes(foto1.slice(30, 90)));

    // 7) Sem chave continua 401 nas portas do chat/anexo.
    const semChaveChat = await post("/chat",
      { pergunta: "guarda essa foto", foto: foto1 }, "errada");
    const semChaveInicio = await post("/arquivo/iniciar",
      { nome: "x.mp4", tamanho: 10 }, "errada");
    prova("sem chave 401 no chat e no anexo",
      semChaveChat.status === 401 && semChaveInicio.status === 401);

    // 8) Tela limpa: rotulo curto e anexo aceita video.
    const pagina = await (await fetch(BASE + "/")).text();
    prova("tela com rotulo curto foto ou video",
      pagina.includes("📸 Foto ou vídeo pra ele ver") &&
      pagina.includes("video/*"));
  } finally {
    servidor.kill("SIGKILL");
  }
  console.log("\n" + passaram + "/" + (passaram + falharam) + " provas");
  process.exit(falharam ? 1 : 0);
})().catch((erro) => { console.error(erro); process.exit(1); });
