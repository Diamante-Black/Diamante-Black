// Prova: espera do armario da Turquesa e 16s (dobro de 8s, ordem do pai).
const assert = require("assert");
const fs = require("fs");
const path = require("path");
let total = 0;
for (const arq of ["lib/chat.js", "lib/bibliotecario.js"]) {
  const texto = fs.readFileSync(path.join(__dirname, "..", arq), "utf8");
  assert.ok(!texto.includes("CASA_DOC_TIMEOUT_MS) || 8000"),
    arq + " ainda desiste em 8s");
  total += (texto.match(/CASA_DOC_TIMEOUT_MS\) \|\| 16000/g) || []).length;
}
assert.strictEqual(total, 4, "esperava 4 esperas de 16s, achei " + total);
console.log("OK   armario da Turquesa espera 16s nos 4 caminhos");
