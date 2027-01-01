// Revisao do video 2026-12-30 (arquivos trazidos pelo pai):
// 1) compressor limita largura E altura: video em pe encolhe;
// 2) video guardado em binario puro no Mongo, sem o peso do
//    base64; leitura aceita binario novo e base64 antigo.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { Armario } = require("../lib/armario");
const { comprimirVideo } = require("../lib/video");

let passaram = 0, falharam = 0;
function prova(nome, condicao, detalhe = "") {
  if (condicao) { passaram++; console.log("OK  ", nome, detalhe); }
  else { falharam++; console.log("FALHOU", nome, detalhe); }
}
function dimensoes(caminho) {
  const saida = execFileSync("ffprobe", ["-v", "error",
    "-select_streams", "v:0", "-show_entries", "stream=width,height",
    "-of", "csv=p=0", caminho], { encoding: "utf8" }).trim();
  const [largura, altura] = saida.split(",").map(Number);
  return { largura, altura };
}

(async () => {
  // Video em pe de verdade: 720x1280, 6s, taxa alta.
  const emPe = path.join(os.tmpdir(), "onix-teste-video-em-pe.mp4");
  execFileSync("ffmpeg", ["-y", "-f", "lavfi",
    "-i", "testsrc2=size=720x1280:rate=30:duration=6",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-b:v", "4000k",
    emPe], { stdio: "ignore" });
  const tamanhoAntes = fs.statSync(emPe).size;
  const comprimido = await comprimirVideo(emPe, tamanhoAntes);
  try {
    const dim = dimensoes(comprimido.caminho);
    prova("video em pe encolhe largura E altura",
      dim.largura <= 640 && dim.altura <= 640,
      "720x1280 -> " + dim.largura + "x" + dim.altura);
    prova("proporcao em pe mantida (altura maior que largura)",
      dim.altura > dim.largura);
    prova("comprimiu de verdade",
      comprimido.tamanho_depois < tamanhoAntes / 3,
      tamanhoAntes + " -> " + comprimido.tamanho_depois);

    // Guardado em binario puro, devolvido igual.
    const armario = new Armario();
    const bytes = fs.readFileSync(comprimido.caminho);
    const guardado = await armario.guardarVideo({
      titulo: "Video em pe", fonte: "em-pe.mp4",
      etiquetas: ["empe"], nivel: "so_pai",
      tamanho_antes: tamanhoAntes,
      tamanho_depois: bytes.length,
      duracao_segundos: comprimido.duracao_segundos,
      impressao_digital: "digital-em-pe", dados: bytes,
    });
    const registro = armario.videos[0];
    prova("guardado em binario puro, sem dados_base64",
      Buffer.isBuffer(registro.dados) &&
      registro.dados.equals(bytes) &&
      registro.dados_base64 === undefined);
    const lido = await armario.obterVideo(guardado.video.id, "so_pai");
    prova("binario devolvido igual ao guardado",
      lido && lido.dados.equals(bytes));
    const lista = await armario.listarVideos("so_pai");
    prova("ficha sem dados nem base64",
      lista.length === 1 && !lista[0].dados &&
      !lista[0].dados_base64);

    // Como o Mongo devolve: Binary com o Buffer em .buffer.
    registro.dados = { buffer: bytes };
    const lidoBinary = await armario.obterVideo(guardado.video.id, "so_pai");
    prova("leitura aceita Binary do Mongo (.buffer)",
      lidoBinary && lidoBinary.dados.equals(bytes));

    // Video antigo, guardado em base64, continua lendo.
    armario.videos.push({
      id: "video-antigo", titulo: "Video antigo", fonte: "a.mp4",
      nivel: "so_pai", etiquetas: [], tamanho_antes: 10,
      tamanho_depois: bytes.length, duracao_segundos: 6,
      impressao_digital: "digital-antiga", casa_origem: "onix",
      data_entrada: new Date().toISOString(), estado: "ativo",
      dados_base64: bytes.toString("base64"),
    });
    const lidoAntigo = await armario.obterVideo("video-antigo", "so_pai");
    prova("video antigo em base64 continua lendo",
      lidoAntigo && lidoAntigo.dados.equals(bytes));
    const lista2 = await armario.listarVideos("so_pai");
    prova("lista com novo e antigo, fichas sem dados",
      lista2.length === 2 &&
      lista2.every((v) => !v.dados && !v.dados_base64));
    prova("nivel familia nao puxa video so-pai",
      (await armario.obterVideo(guardado.video.id, "familia")) === null);
  } finally {
    fs.rmSync(emPe, { force: true });
    fs.rmSync(comprimido.caminho, { force: true });
  }
  console.log("\n" + passaram + " passaram, " + falharam + " falharam");
  process.exit(falharam ? 1 : 0);
})().catch((erro) => { console.error(erro); process.exit(1); });
