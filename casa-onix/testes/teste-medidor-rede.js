const assert = require("assert");
globalThis.fetch = async () => {
  await new Promise((r) => setTimeout(r, 1100));
  return { status: 429 };
};
require("../lib/medidor-rede");
const linhas = []; const antes = console.log;
console.log = (t) => linhas.push(t);
(async () => {
  const r = await fetch("https://exemplo.com/v1/x?key=SEGREDO");
  console.log = antes;
  assert.equal(r.status, 429);
  assert.match(linhas[0], /"host":"exemplo.com".*"status":429/);
  assert.doesNotMatch(linhas[0], /SEGREDO/);
  console.log("OK medidor de rede");
})();
