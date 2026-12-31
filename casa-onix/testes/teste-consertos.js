// Prova dos consertos: acento partido, plural e correcao do pai.
process.env.ONIX_ADMIN_KEY = "chave-de-teste";
delete process.env.MONGODB_URI;
const assert = require("assert");
const http = require("http");
const { servidor, armario } = require("../server");
const { responderChat } = require("../lib/chat");
(async () => {
  await armario.ligar();
  await new Promise((r) => servidor.listen(0, r));
  const corpo = Buffer.from(JSON.stringify(
    { titulo: "Nota", texto: "coração", nivel: "so_pai" }));
  const corte = corpo.indexOf(Buffer.from("ç")) + 1;
  await new Promise((fim) => {
    const req = http.request({ port: servidor.address().port, method: "POST",
      path: "/alimentar", headers: { "x-onix-key": "chave-de-teste",
        "content-length": corpo.length } },
      (res) => { res.resume(); res.on("end", fim); });
    req.write(corpo.subarray(0, corte));
    setTimeout(() => req.end(corpo.subarray(corte)), 100);
  });
  assert.strictEqual(armario.pedacos.at(-1).texto, "coração");
  console.log("OK   acento partido chega inteiro");
  await armario.alimentar({ titulo: "Receita de bolo",
    texto: "Bata três ovos com açúcar.", nivel: "so_pai" });
  const r = await responderChat(armario, "como faz bolos?", "so_pai");
  assert.match(r.resposta, /três ovos/);
  console.log("OK   plural acha o singular");
  await armario.corrigir({ errado: "o bolo leva três ovos",
    certo: "o bolo leva quatro ovos", nivel: "so_pai" });
  const c = await responderChat(armario, "quantos ovos vão no bolo?", "so_pai");
  assert.match(c.resposta, /quatro ovos/);
  console.log("OK   correcao do pai entra na conversa");
  const p = await armario.buscarInteiro("ovos do bolo", "publico", 3);
  assert.strictEqual(p.achados.length, 0);
  console.log("OK   correcao so-pai nao vaza pro publico");
  process.exit(0);
})().catch((e) => { console.error("FALHOU", e.message); process.exit(1); });
