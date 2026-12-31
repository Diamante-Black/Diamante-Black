// Espera depois do 429 = 1 minuto (pedido do pai,
// 2026-12-30). Antes era 5 min, crescente ate 15.
const fs = require("fs");
const path = require("path");
const rag = fs.readFileSync(
  path.join(__dirname, "..", "lib", "rag.js"), "utf8");
let passou = 0, total = 0;
function confere(nome, ok) {
  total++;
  if (ok) passou++;
  console.log((ok ? "ok " : "FALHOU ") + nome);
}
confere("organizar: pausaAte + 60*1000",
  (rag.match(/pausaAte = Date\.now\(\) \+ 60 \* 1000/g) || [])
    .length === 2);
confere("fundo: base 60*1000",
  rag.includes("pausa429Ms ?? 60 * 1000"));
confere("fundo: teto 60*1000, sem crescer pra 15 min",
  rag.includes("pausa429Base * limitesSeguidos, 60 * 1000)"));
confere("nenhum 5*60*1000 sobrou no rag",
  !rag.includes("5 * 60 * 1000"));
confere("texto honesto: pausa de 1 minuto",
  rag.includes("pausa de 1 minuto") &&
  !rag.includes("pausa de 5 minutos"));
console.log(passou + "/" + total);
process.exit(passou === total ? 0 : 1);
