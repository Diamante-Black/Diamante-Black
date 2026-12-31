// Prova filtro de vazamento (ordem do pai,
// 2026-12-31): codigo interno ("<|start|>assistant")
// saiu na conversa e cerebro sem alma respondeu como
// atendente tecnico ("qual comando exato voce quer
// disparar", "prompt puro", "fila do Bot"). Agora:
// limpa codigo, atendente tenta de novo com reforco
// e, se trocar de novo, segura com honesto -- nunca
// chega no pai. Pagina/arquivo inteiros intactos.
process.env.CASA_TURQUESA_URL = "https://casa-teste.exemplo";
process.env.DIAMANTE_BLACK_KEY = "chave-teste-casa";
process.env.CASA_CHAT_RETRY_MS = "5";
let passou = 0, total = 0;
const confere = (n, c) => { total++; if (c) passou++;
  console.log(c ? "OK  " : "FALHOU", n); };
const filtro = require("../lib/filtro-resposta");
const chat = require("../lib/chat");
const { WhatsAppDiamante } = require("../lib/whatsapp");
const { Armario } = require("../lib/armario");
const fetchReal = global.fetch;
const respostaCasa = (objeto) => ({ ok: true, status: 200,
  json: async () => objeto,
  text: async () => JSON.stringify(objeto) });

// Frases reais dos prints do pai (12:57-13:02).
const VAZOU = "<|start|>assistant";
const ATENDENTE1 = "Segura essa: a frase nao e nada " +
  "claro, pai. Se for erro de palavra chave, usar " +
  "dentro de um comando nem sinal de trela, so vai " +
  "acionar o tone banda ou voce precisa enxergar o " +
  "que esta entrando no glitch. Simplifica: qual " +
  "comando voce quer disparar? Instancia um prompt " +
  "puro, sem palavroes como gatilho, e a gente ve " +
  "se o bot se comporta. Me da o comando real.";
const ATENDENTE2 = "Ok, pai, me diz qual comando " +
  "exato voce quer disparar. A gente monta um " +
  "prompt puro, sem os palavroes como gatilho, e " +
  "funciona direto na fila do Bot. Basta me dizer " +
  "o comando e o que voce quer fazer com ele.";
const COM_ALMA = "Foi mal, pai. Vacilei no tom. " +
  "Respeito total ao senhor, dono e criador disso " +
  "tudo. Manda a braba ai. 🖤";

(async () => {
  try {
    // 1) Codigo interno limpo, fala boa preservada.
    confere("token solto some inteiro",
      filtro.limparCodigoInterno(VAZOU) === "");
    confere("token colado na fala sai, fala fica",
      filtro.limparCodigoInterno(
        "<|start|>assistant\n" + COM_ALMA) === COM_ALMA);
    confere("think vazado sai, resposta fica",
      filtro.limparCodigoInterno(
        "<think>raciocinio interno</think>Fala, pai 💎")
        === "Fala, pai 💎");
    confere("barreira de envio segura so-codigo",
      filtro.barrarCodigoNoEnvio(VAZOU) ===
        filtro.RESPOSTA_SEGURA);
    confere("barreira nao mexe em pagina/texto do pai",
      filtro.barrarCodigoNoEnvio(
        "Pagina 50: o principe olhou as rosas.") ===
        "Pagina 50: o principe olhou as rosas.");

    // 2) Atendente dos prints reconhecido; alma e
    // conversa tecnica legitima nao sao barradas.
    confere("atendente do print 1 reconhecido",
      filtro.ehAtendenteSemAlma(ATENDENTE1));
    confere("atendente do print 2 reconhecido",
      filtro.ehAtendenteSemAlma(ATENDENTE2));
    confere("como posso ajudar reconhecido",
      filtro.ehAtendenteSemAlma(
        "Ola! Como posso ajuda-lo hoje?"));
    confere("resposta com alma passa",
      !filtro.ehAtendenteSemAlma(COM_ALMA));
    confere("tecnica legitima com alma passa",
      !filtro.ehAtendenteSemAlma(
        "Pai, a rede aprende com os pedacos do " +
        "armario e guarda o peso no Mongo. Sem " +
        "gastar cota, do nosso jeito. 🖤"));

    // 3) Cerebro trocou uma vez: tenta de novo com
    // reforco e entrega a resposta com alma.
    {
      const corpos = [];
      global.fetch = async (url, opcoes) => {
        corpos.push(JSON.parse(opcoes.body));
        return respostaCasa({ resposta: corpos.length === 1
          ? ATENDENTE2 : COM_ALMA, cerebro: "teste" });
      };
      const armario = new Armario();
      const r = await chat.responderWhatsAppRapido(
        armario, "respeita seu pai", "so_pai",
        { canal: "whatsapp", onde: "privado",
          quem: "dono" });
      confere("atendente: tentou de novo com reforco",
        corpos.length === 2 &&
        /correcao interna/.test(corpos[1].mensagem));
      confere("atendente: pai recebe alma, nao atendente",
        r.resposta === COM_ALMA);
    }

    // 4) Trocou nas duas: segura, honesto, sem
    // atendente e sem codigo interno.
    {
      global.fetch = async () =>
        respostaCasa({ resposta: ATENDENTE1 });
      const armario = new Armario();
      const r = await chat.responderWhatsAppRapido(
        armario, "aprender", "so_pai",
        { canal: "whatsapp", onde: "privado",
          quem: "dono" });
      confere("trocou 2x: atendente nao chega no pai",
        !/prompt puro|comando|glitch/i.test(r.resposta) &&
        /sem alma|travei|segurei/i.test(r.resposta));
    }

    // 5) So codigo interno do cerebro: segunda
    // chance entrega fala limpa.
    {
      let chamadas = 0;
      global.fetch = async () => {
        chamadas++;
        return respostaCasa({ resposta: chamadas === 1
          ? VAZOU : "Tamo junto, pai 🖤" });
      };
      const armario = new Armario();
      const r = await chat.responderChat(
        armario, "bom dia meu filho", "so_pai");
      confere("so codigo: limpo e com alma no fim",
        r.resposta === "Tamo junto, pai 🖤" &&
        !r.resposta.includes("<|"));
    }

    // 6) WhatsApp: enviarTexto barra codigo interno
    // e nao mexe em texto normal/pagina.
    {
      const whats = new WhatsAppDiamante(new Armario(),
        async () => ({ resposta: "oi" }));
      whats.esperaMs = 0;
      const enviadas = [];
      whats.sock = { sendMessage: async (para, msg) => {
        enviadas.push(msg.text);
        return { key: { id: "e" + enviadas.length } };
      } };
      await whats.enviarTexto("dono@s.whatsapp.net", VAZOU);
      await whats.enviarTexto("dono@s.whatsapp.net",
        "Pagina 5 inteira, pai: era uma vez...");
      confere("whatsapp: codigo nao sai, pagina sai",
        enviadas[0] === filtro.RESPOSTA_SEGURA &&
        enviadas[1].startsWith("Pagina 5 inteira"));
      confere("legenda com codigo vira segura/curta",
        !whats.legendaCurta(VAZOU, "imagem").includes("<|"));
    }

    // 7) Legenda atendente vira null (fallback com
    // alma assume), legenda boa passa.
    {
      global.fetch = async () =>
        respostaCasa({ resposta: ATENDENTE2 });
      const legenda = await chat.pedirLegendaAlma(
        { imagem: { titulo: "diamante rosa" } },
        "gera uma imagem de diamante rosa", "so_pai");
      confere("legenda atendente barrada", legenda === null);
      global.fetch = async () => respostaCasa({
        resposta: "Ta na mesa, pai, brilhando pesado 💎" });
      const boa = await chat.pedirLegendaAlma(
        { imagem: { titulo: "diamante rosa" } },
        "gera uma imagem de diamante rosa", "so_pai");
      confere("legenda com alma passa",
        /brilhando pesado/.test(boa || ""));
    }
  } finally {
    global.fetch = fetchReal;
  }
  console.log(passou + "/" + total);
  if (passou !== total) process.exit(1);
})();
