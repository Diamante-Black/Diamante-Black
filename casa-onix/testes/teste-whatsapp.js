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
const { reconhecer, decidirQueda, reconhecerComLid,
  numeroLimpo, mesmoNumero } = require("../lib/whatsapp");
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

  // Nono digito (correcao do pai): a Meta mostra um 9 a
  // mais; mesmo celular nas duas formas e o mesmo numero.
  const COM9 = "5571987654321", SEM9 = "557187654321";
  confere("dono salvo sem 9 reconhece mensagem com 9",
    reconhecer(COM9 + "@s.whatsapp.net", SEM9).ehDono === true);
  confere("dono salvo com 9 reconhece mensagem sem 9",
    reconhecer(SEM9 + "@s.whatsapp.net", COM9).ehDono === true);
  confere("sem DDI tambem casa nas duas formas",
    reconhecer(COM9 + "@s.whatsapp.net", "7187654321").ehDono === true &&
    mesmoNumero("71987654321", SEM9) === true);
  confere("numero diferente de verdade nao reconhece",
    reconhecer("5571987654322@s.whatsapp.net", SEM9).ehDono === false &&
    reconhecer("557187654322@s.whatsapp.net", COM9).ehDono === false &&
    reconhecer("5572987654321@s.whatsapp.net", COM9).ehDono === false);
  confere("fixo nao ganha 9 nem vira celular de outro",
    mesmoNumero("557132654321", "5571932654321") === false &&
    numeroLimpo("557132654321") === "557132654321");
  confere("forma limpa: celular salva/exibe com 55+DDD+9",
    numeroLimpo(SEM9) === COM9 && numeroLimpo(COM9) === COM9 &&
    numeroLimpo("71 8765-4321") === COM9);
  // Com ou sem 55, com ou sem 9, com espaco/parenteses/
  // traco: tudo o mesmo numero (nota do pai).
  const formasDigitadas = ["5571987654321", "557187654321",
    "71987654321", "7187654321", "+55 71 98765-4321",
    "+55 (71) 8765-4321", "(71) 98765-4321", "71 8765-4321"];
  confere("todas as combinacoes 55/9/formatacao = mesmo dono",
    formasDigitadas.every((f) =>
      numeroLimpo(f) === COM9 &&
      reconhecer(COM9 + "@s.whatsapp.net", f).ehDono === true &&
      reconhecer(SEM9 + "@s.whatsapp.net", f).ehDono === true));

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
  confere("comum privado responde, grupo nao",
    enviadas.length === 1 &&
    enviadas[0].para === COMUM + "@s.whatsapp.net" &&
    whatsapp.contagem.comum === 1 &&
    whatsapp.contagem.grupo === 1);
  await whatsapp.receber(
    evento(DONO + "@s.whatsapp.net", "quem e teu criador?"));
  confere("privado do dono responde pelo chat que ja existe",
    enviadas.length === 2 &&
    enviadas[1].para === DONO + "@s.whatsapp.net" &&
    enviadas[0].texto.length > 0 &&
    whatsapp.contagem.dono === 1);


  // Mapa da Esmeralda: 515 reconecta, despareio limpa,
  // 408 avisa da biblioteca, LID do dono, ACK desligado.
  confere("515 pos-pareamento: reinicio normal, reconecta",
    decidirQueda(515, "esperando") === "reconectar");
  confere("despareio de verdade: limpa credenciais",
    decidirQueda(401, "conectado") === "limpar");
  confere("loop 408: aviso simples da biblioteca",
    decidirQueda(408, "esperando") === "aviso408");
  confere("ACK de status desligado (padrao novo)",
    whatsapp.ackStatus === false);
  const antesStatus = enviadas.length;
  await whatsapp.receber(evento("status@broadcast", "status"));
  confere("status ignorado: sem ACK, sem resposta",
    enviadas.length === antesStatus);
  confere("LID sozinho sem par nao vira dono",
    reconhecerComLid("999888@lid", null, DONO, {}).ehDono === false);
  confere("LID com par do numero do dono reconhece",
    reconhecerComLid("999888@lid", DONO + "@s.whatsapp.net",
      DONO, {}).ehDono === true &&
    reconhecerComLid("999888@lid", null, DONO,
      { "999888": DONO }).ehDono === true);
  await whatsapp.receber({ messages: [{ key: {
    remoteJid: "999888@lid", remoteJidAlt: DONO + "@s.whatsapp.net",
    fromMe: false }, message: { conversation: "sou eu pai" } }] });
  confere("privado do dono por LID responde e aprende o par",
    enviadas.length === antesStatus + 1 &&
    whatsapp.lidMapa["999888"] === DONO);
  // Prova real 2026-12-30: pai mandou no privado e o
  // terminal ficou mudo. Toda chegada registra linha.
  const logsAntes = whatsapp.logs.length;
  await whatsapp.receber(evento(COMUM + "@s.whatsapp.net", "oi de novo"));
  await whatsapp.receber(evento("12345@g.us", "grupo de novo",
    COMUM + "@s.whatsapp.net"));
  await whatsapp.receber({ type: "notify", messages: [{ key: {
    remoteJid: DONO + "@s.whatsapp.net", fromMe: true },
    message: { conversation: "eu mesmo" } }] });
  await whatsapp.receber({ type: "notify", messages: [{ key: {
    remoteJid: "777666@lid", fromMe: false },
    message: { conversation: "quem sou eu" } }] });
  const logsChegada = whatsapp.logs.slice(logsAntes).join("\n");
  confere("toda chegada loga: comum, grupo, dono pelo outro aparelho, LID sem par",
    logsChegada.includes("privado de comum (texto)") &&
    logsChegada.includes("grupo do comum (texto)") &&
    logsChegada.includes("texto do dono pelo outro aparelho") &&
    logsChegada.includes("via LID sem par") &&
    !logsChegada.includes(COMUM) &&
    !logsChegada.includes("oi de novo"));
  const antesEfemera = enviadas.length;
  await whatsapp.receber({ type: "notify", messages: [{ key: {
    remoteJid: "999888@lid", remoteJidAlt: DONO + "@s.whatsapp.net",
    fromMe: false, id: "msg-efemera-1" },
    message: { ephemeralMessage: { message: {
      extendedTextMessage: { text: "quem e teu pai?" } } } } }] });
  confere("dono por LID+alt em ephemeral responde e loga",
    enviadas.length === antesEfemera + 1 &&
    whatsapp.logs.join("\n")
      .includes("mensagem do dono recebida (privado, texto)"));
  await whatsapp.receber({ type: "append", messages: [{ key: {
    remoteJid: DONO + "@s.whatsapp.net", fromMe: false,
    id: "msg-efemera-1" },
    message: { conversation: "quem e teu pai?" } }] });
  confere("append repetido nao responde duas vezes, mas loga",
    enviadas.length === antesEfemera + 1 &&
    whatsapp.logs.join("\n").includes("repetida, ignorada"));
  const antesStub = enviadas.length;
  await whatsapp.receber({ type: "notify", messages: [{ key: {
    remoteJid: DONO + "@s.whatsapp.net", fromMe: false,
    id: "msg-stub-1" }, messageStubType: 2 }] });
  confere("stub do dono: loga e responde honesto, sem silencio",
    enviadas.length === antesStub + 1 &&
    /só respondo texto/.test(enviadas[antesStub].texto) &&
    whatsapp.logs.join("\n")
      .includes("mensagem do dono recebida (privado, stub)"));
  const responderOriginal = whatsapp.responder;
  whatsapp.responder = async () => { throw new Error("caiu"); };
  const antesErro = enviadas.length;
  await whatsapp.receber(evento(DONO + "@s.whatsapp.net", "oi cerebro"));
  whatsapp.responder = responderOriginal;
  confere("erro do cerebro: log simples e resposta honesta",
    enviadas.length === antesErro + 1 &&
    /travei aqui/.test(enviadas[antesErro].texto) &&
    whatsapp.logs.join("\n")
      .includes("cerebro nao respondeu agora"));
  whatsapp.ultimaRespostaEm = Date.now();
  confere("6s entre mensagens seguidas em sequencia",
    whatsapp.esperaSequenciaMs === 6000 &&
    whatsapp.esperaSequenciaRestante() > 5000);
  whatsapp.ultimaRespostaEm = 0;
  const versaoNova = await whatsapp.versaoWhats({
    fetchLatestBaileysVersion: async () =>
      ({ version: [2, 3000, 1], isLatest: true }) });
  const versaoReserva = await whatsapp.versaoWhats({
    fetchLatestBaileysVersion: async () => {
      throw new Error("sem rede"); } });
  confere("versao do WhatsApp Web: nova buscada, reserva guardada",
    JSON.stringify(versaoNova) === "[2,3000,1]" &&
    JSON.stringify(versaoReserva) === "[2,3000,1]");


  const pairingSemChave = await post("/whatsapp/pairing", {});
  const logsSemChave = await post("/whatsapp/logs/limpar", {});
  confere("pairing e limpar logs sem chave: 401",
    pairingSemChave.status === 401 && logsSemChave.status === 401);
  const pairing = await post("/whatsapp/pairing", {}, chave)
    .then((r) => r.json());
  confere("pairing code aparece so admin, com prazo",
    /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(pairing.pairing_codigo || ""));
  const statusLogs = await fetch(base + "/whatsapp/status",
    { headers: chave }).then((r) => r.json());
  const logsTexto = (statusLogs.logs || []).join("\n");
  confere("terminal de logs com hora, portugues simples",
    /\d{2}:\d{2}:\d{2} /.test(logsTexto) &&
    logsTexto.includes("mensagem do dono recebida"));
  confere("log sem conteudo, numero inteiro nem segredo",
    !logsTexto.includes("quem e teu criador") &&
    !logsTexto.includes(DONO) && !logsTexto.includes(BOT) &&
    !logsTexto.includes("creds") &&
    !logsTexto.includes(pairing.pairing_codigo));
  confere("cartoes: tempo online e reconexoes no status",
    typeof statusLogs.tempo_online_seg === "number" &&
    typeof statusLogs.reconexoes === "number");
  for (let i = 0; i < 130; i++) whatsapp.registrar("linha " + i);
  confere("teto de 100 linhas de log", whatsapp.logs.length === 100);
  await post("/whatsapp/logs/limpar", {}, chave);
  const limpo = await fetch(base + "/whatsapp/status",
    { headers: chave }).then((r) => r.json());
  confere("botao limpar zera o terminal",
    (limpo.logs || []).length === 0);

  const salvoSem9 = await post("/whatsapp/numeros",
    { numero_bot: "(71) 8765-4322",
      numero_dono: "+55 (71) 8765-4321" },
    chave).then((r) => r.json());
  const statusLimpo = await fetch(base + "/whatsapp/status",
    { headers: chave }).then((r) => r.json());
  confere("salvar sem 9 guarda e exibe a forma limpa com 9",
    salvoSem9.numero_bot === "5571987654322" &&
    salvoSem9.numero_dono === "5571987654321" &&
    statusLimpo.numero_dono === "5571987654321" &&
    !(statusLimpo.logs || []).join("\n")
      .includes("5571987654321"));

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
