// Prova do painel WhatsApp (2026-12-30, ordem do pai).
// Motor falso: nunca pareia numero real. Numeros abaixo
// sao inventados so pra prova. Portas so admin, QR so
// atras da chave, dono reconhecido pelo numero, comum e
// grupo nao respondem, desparear limpa a sessao.
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste-whats";
process.env.DIAMANTE_BLACK_KEY = "chave-diamante-de-teste-whats";
process.env.ONIX_WHATSAPP_FALSO = "sim";
delete process.env.MONGODB_URI;
const { servidor, whatsapp } = require("../server");
const { reconhecer } = require("../lib/whatsapp");
whatsapp.esperaMs = 0;

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}
const DONO = "5571900000001";
const BOT = "5571900000002";
const COMUM = "5571900000003";

servidor.listen(0, async () => {
  const base = "http://127.0.0.1:" + servidor.address().port;
  const chave = { "x-onix-key": "chave-admin-de-teste-whats" };
  const post = (rota, corpo, cab) => fetch(base + rota, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cab || {}) },
    body: JSON.stringify(corpo || {}),
  });

  const tela = await fetch(base + "/").then((r) => r.text());
  confere("grupo WhatsApp na tela, limpo e neon",
    tela.includes("📲 WhatsApp — Diamante Black") &&
    tela.includes('id="whats-numero-bot"') &&
    tela.includes('id="whats-numero-dono"') &&
    tela.includes('onclick="gerarQrWhats()">Gerar QR code</button>') &&
    tela.includes('id="whats-qr"') &&
    tela.includes('onclick="desparearWhats()">Desparear</button>') &&
    tela.includes("Risco de bloqueio do WhatsApp existe"));

  for (const rota of ["/whatsapp/status"]) {
    const r = await fetch(base + rota);
    confere(rota + " sem chave: 401, QR nunca publico",
      r.status === 401);
  }
  for (const rota of ["/whatsapp/numeros", "/whatsapp/qr",
                      "/whatsapp/desparear"]) {
    const r = await post(rota, {});
    confere(rota + " sem chave: 401", r.status === 401);
  }

  const qrSemNumeros = await post("/whatsapp/qr", {}, chave)
    .then((r) => r.json());
  confere("QR sem numeros salvos: erro simples",
    /salva o número/.test(qrSemNumeros.erro || ""));

  const invalido = await post("/whatsapp/numeros",
    { numero_bot: "123", numero_dono: DONO }, chave);
  confere("numero invalido nao salva", invalido.status === 400);

  const salvo = await post("/whatsapp/numeros",
    { numero_bot: BOT, numero_dono: DONO }, chave)
    .then((r) => r.json());
  confere("numeros do bot e do dono salvos",
    salvo.ok === true && salvo.numero_bot === BOT &&
    salvo.numero_dono === DONO);

  const qr = await post("/whatsapp/qr", {}, chave)
    .then((r) => r.json());
  confere("QR de teste aparece so admin, esperando escanear",
    qr.estado === "esperando" &&
    typeof qr.qr_imagem === "string" &&
    qr.qr_imagem.startsWith("data:image/png"));

  const status = await fetch(base + "/whatsapp/status",
    { headers: chave }).then((r) => r.json());
  confere("status traz numeros e contagem, sem segredo",
    status.numero_dono === DONO && status.contagem &&
    !JSON.stringify(status).includes("creds"));

  confere("dono reconhecido pelo numero = pai so_pai",
    reconhecer(DONO + "@s.whatsapp.net", DONO).ehDono === true &&
    reconhecer(DONO + "@s.whatsapp.net", DONO).nivel === "so_pai");
  confere("comum nao vira dono nem chamando de pai",
    reconhecer(COMUM + "@s.whatsapp.net", DONO).ehDono === false);

  // So privado do dono responde; comum e grupo so contam.
  const enviadas = [];
  whatsapp.sock = { sendMessage: async (para, msg) => {
    enviadas.push({ para, texto: msg.text });
  } };
  const evento = (remetente, texto, participante) => ({
    messages: [{ key: { remoteJid: remetente, fromMe: false,
      ...(participante ? { participant: participante } : {}) },
      message: { conversation: texto } }],
  });
  await whatsapp.receber(evento(COMUM + "@s.whatsapp.net", "oi"));
  await whatsapp.receber(evento("12345@g.us", "oi grupo",
    DONO + "@s.whatsapp.net"));
  confere("comum e grupo nao recebem resposta (sem flood)",
    enviadas.length === 0 && whatsapp.contagem.comum === 1 &&
    whatsapp.contagem.grupo === 1);
  await whatsapp.receber(
    evento(DONO + "@s.whatsapp.net", "quem e teu criador?"));
  confere("privado do dono responde pelo chat que ja existe",
    enviadas.length === 1 &&
    enviadas[0].para === DONO + "@s.whatsapp.net" &&
    enviadas[0].texto.length > 0 &&
    whatsapp.contagem.dono === 1);

  await whatsapp.gravarSessao("creds", "sessao-de-teste");
  const despareado = await post("/whatsapp/desparear", {}, chave)
    .then((r) => r.json());
  confere("desparear volta pra desconectado e limpa sessao",
    despareado.estado === "desconectado" &&
    (await whatsapp.lerSessao("creds")) === null);
  const depois = await fetch(base + "/whatsapp/status",
    { headers: chave }).then((r) => r.json());
  confere("depois de desparear, sem QR na tela",
    depois.estado === "desconectado" && !depois.qr_imagem);

  console.log("\n" + passou + "/" + total);
  servidor.close();
  process.exit(passou === total ? 0 : 1);
});
