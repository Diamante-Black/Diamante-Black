// Marcador compacto de volta (pai, 30/12): uma linha
// de numeros, barra fina, sem cartoes grandes.
// Biblioteca nao muda.
const fs = require("fs");
const path = require("path");
const tela = fs.readFileSync(path.join(__dirname, "..",
  "public", "index.html"), "utf8");
let ok = 0, total = 0;
function prova(nome, cond) {
  total++;
  if (cond) { ok++; console.log("ok -", nome); }
  else console.log("FALHOU -", nome);
}
prova("cartoes grandes do marcador escondidos",
  tela.includes("#memoria-cartoes{display:none}"));
prova("titulo grande do marcador escondido",
  tela.includes("#memoria-marcador .painel-topo{display:none}"));
prova("barra fina",
  tela.includes("#memoria-barra{height:6px"));
prova("uma linha com numeros reais",
  tela.includes("partesContagem") &&
  tela.includes("mb(d.usado)") &&
  tela.includes("d.porcento"));
prova("ids do marcador intactos",
  tela.includes('id="memoria-marcador"') &&
  tela.includes('id="memoria-barra"') &&
  tela.includes('id="memoria-texto"'));
prova("biblioteca intacta",
  tela.includes("Biblioteca da <span>Gemini</span>") &&
  tela.includes('onclick="varrerBiblioteca()"'));
console.log(ok + "/" + total);
process.exit(ok === total ? 0 : 1);
