// Prova upload honesto 2026-12-30: O Pequeno Principe
// deu verde na tela e nao gravou, porque "desenha-me"
// contem "senha" e a trava de segredo barrou, com o erro
// empurrado pra lista de sucesso. Agora: livro com
// "desenha-me um carneiro" grava documento + pedacos
// conferidos; falha de verdade e erro, nunca verde falso.
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste";
const { servidor } = require("../server");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}
function montarPdf(objetos) {
  let pdf = "%PDF-1.4\n";
  const posicoes = [];
  objetos.forEach((corpo, i) => {
    posicoes.push(Buffer.byteLength(pdf, "latin1"));
    pdf += (i + 1) + " 0 obj\n" + corpo + "\nendobj\n";
  });
  const inicioXref = Buffer.byteLength(pdf, "latin1");
  pdf += "xref\n0 " + (objetos.length + 1) +
    "\n0000000000 65535 f \n";
  for (const p of posicoes)
    pdf += String(p).padStart(10, "0") + " 00000 n \n";
  pdf += "trailer\n<< /Size " + (objetos.length + 1) +
    " /Root 1 0 R >>\nstartxref\n" + inicioXref + "\n%%EOF";
  return Buffer.from(pdf, "latin1");
}
function pdfTexto(frase) {
  const conteudo = "BT /F1 24 Tf 72 720 Td (" + frase + ") Tj ET";
  return montarPdf([
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] " +
      "/Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    "<< /Length " + conteudo.length + " >>\nstream\n" +
      conteudo + "\nendstream",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ]);
}

servidor.listen(0, async () => {
  const base = "http://127.0.0.1:" + servidor.address().port;
  const admin = { "x-onix-key": "chave-admin-de-teste" };
  const chamar = (rota, opcoes = {}) => fetch(base + rota, {
    ...opcoes, headers: { ...admin, ...(opcoes.headers || {}) },
  }).then(async (r) => ({ status: r.status,
    corpo: await r.json() }));
  async function enviar(nome, dados, titulo, etiquetas) {
    const inicio = await chamar("/arquivo/iniciar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ nome, tamanho: dados.length,
        titulo, etiquetas }),
    });
    const id = inicio.corpo.upload_id;
    const fatia = inicio.corpo.fatia_bytes;
    const totalFatias = Math.max(1,
      Math.ceil(dados.length / fatia));
    for (let n = 0; n < totalFatias; n++) {
      await chamar("/arquivo/fatia", {
        method: "POST",
        headers: { "x-upload-id": id,
          "x-fatia-numero": String(n) },
        body: dados.slice(n * fatia, (n + 1) * fatia),
      });
    }
    return chamar("/arquivo/finalizar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ upload_id: id }),
    });
  }
  const memoria = () => chamar("/memoria")
    .then((r) => Object.fromEntries(
      r.corpo.itens.map((i) => [i.nome, i.quantidade])));

  const antes = await memoria();
  const frase = "Por favor desenha-me um carneiro " +
    "desenha-me um carneiro no deserto do principe";
  const livro = await enviar(
    "o-pequeno-principe.pdf", pdfTexto(frase),
    "O Pequeno Principe autor Antoine de Saint Exupery",
    ["livro", "documento", "pequeno", "principe"]);
  confere("livro com desenha-me grava de verdade",
    livro.status === 200 && livro.corpo.ok === true &&
    livro.corpo.entrou.length === 1 &&
    livro.corpo.entrou[0].pedacos >= 1 &&
    livro.corpo.entrou[0].recado
      .includes("gravados e conferidos"));
  const depois = await memoria();
  confere("marcador sobe documento e pedacos de verdade",
    depois.documentos === antes.documentos + 1 &&
    depois.pedacos > antes.pedacos);

  const repetido = await enviar(
    "o-pequeno-principe.pdf", pdfTexto(frase),
    "O Pequeno Principe autor Antoine de Saint Exupery",
    ["livro", "documento"]);
  const depoisRepetido = await memoria();
  confere("duplicado reconhecido com pedacos conferidos",
    repetido.corpo.entrou[0].duplicado === true &&
    depoisRepetido.documentos === depois.documentos &&
    depoisRepetido.pedacos === depois.pedacos);

  const segredo = await enviar("segredo.txt",
    Buffer.from("senha: valor-de-teste-nao-entra"),
    "segredo", []);
  const depoisSegredo = await memoria();
  confere("segredo de verdade falha honesto, sem verde falso",
    segredo.status === 422 && segredo.corpo.ok === false &&
    segredo.corpo.erro.includes("nada foi gravado") &&
    depoisSegredo.documentos === depois.documentos);

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  process.exit(passou === total ? 0 : 1);
});
