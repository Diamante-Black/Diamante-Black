// WhatsApp do Diamante Black (2026-12-30, ordem do pai):
// painel de pareamento igual o Diamante Bot. Motor aberto
// e gratis (@whiskeysockets/baileys, WhatsApp Web), sessao
// guardada no MongoDB do Onix, nunca em codigo/log/chat.
// O pai pareia escaneando o QR com o outro celular dele;
// numero do bot e numero do dono ficam na configuracao.
// Reconhecimento pelo numero: bateu com o dono = pai/mestre
// (so_pai), nao bateu = usuario comum. Nesta primeira fase
// so responde no privado do dono; grupo e comum so contam,
// sem guardar conversa alheia.
// Jeito do Diamante Bot do pai (4 meses no WhatsApp sem
// bloquear, feito certo): numero separado do bot, so
// responde quem chama (nada de spam nem mensagem em
// massa), ritmo humano com pequena espera antes de
// responder, um trabalho por vez, sem flood.

function soDigitos(valor) {
  return String(valor || "").replace(/\D/g, "");
}
function numeroValido(valor) {
  const d = soDigitos(valor);
  return d.length >= 10 && d.length <= 15;
}
// Remetente do WhatsApp vem como 55DDDNUMERO@s.whatsapp.net
// (ou @lid em alguns casos); compara so os digitos.
function reconhecer(remetente, numeroDono) {
  const quem = soDigitos(String(remetente || "").split("@")[0]);
  const dono = soDigitos(numeroDono);
  if (dono && quem && quem === dono)
    return { ehDono: true, nivel: "so_pai", quem: "pai" };
  return { ehDono: false, nivel: "familia", quem: "comum" };
}

class WhatsAppDiamante {
  // responder(texto, nivel) -> {resposta} e o chat que ja
  // existe; motorFalso so para teste local, nunca pareia
  // numero real.
  constructor(armario, responder, opcoes = {}) {
    this.armario = armario;
    this.responder = responder;
    this.motorFalso = !!opcoes.motorFalso;
    this.estado = "desconectado"; // desconectado|esperando|conectado
    this.qrTexto = null;
    this.qrEm = null;
    this.sock = null;
    this.ligando = false;
    this.contagem = { dono: 0, comum: 0, grupo: 0 };
    this.fila = Promise.resolve();
    // Espera humana antes de responder (1,5 a 4s); teste
    // local zera pra nao demorar a prova.
    this.esperaMs = opcoes.esperaMs !== undefined
      ? opcoes.esperaMs : null;
    this.configLocal = null;
    this.sessaoLocal = new Map();
  }
  colConfig() {
    return this.armario.db
      ? this.armario.col("whatsapp_config") : null;
  }
  colSessao() {
    return this.armario.db
      ? this.armario.col("whatsapp_sessao") : null;
  }
  async lerConfig() {
    const col = this.colConfig();
    if (!col) return this.configLocal || {};
    const doc = await col.findOne({ _id: "config" });
    return doc || {};
  }
  async salvarConfig({ numero_bot, numero_dono }) {
    if (!numeroValido(numero_bot))
      return { erro: "número do bot inválido: põe DDD + número" };
    if (!numeroValido(numero_dono))
      return { erro: "número do dono inválido: põe DDD + número" };
    const config = {
      numero_bot: soDigitos(numero_bot),
      numero_dono: soDigitos(numero_dono),
      atualizado_em: new Date().toISOString(),
    };
    const col = this.colConfig();
    if (col) await col.updateOne({ _id: "config" },
      { $set: config }, { upsert: true });
    else this.configLocal = config;
    return { ok: true, ...config };
  }
  async status() {
    const config = await this.lerConfig();
    let qrImagem = null;
    if (this.estado === "esperando" && this.qrTexto) {
      const QRCode = require("qrcode");
      qrImagem = await QRCode.toDataURL(this.qrTexto,
        { width: 320, margin: 2 }).catch(() => null);
    }
    return {
      estado: this.estado,
      numero_bot: config.numero_bot || "",
      numero_dono: config.numero_dono || "",
      qr_imagem: qrImagem,
      contagem: { ...this.contagem },
    };
  }
  // Sessao no Mongo: creds e chaves como texto JSON com
  // BufferJSON do Baileys. Segredo fica so no banco.
  async lerSessao(chave) {
    const col = this.colSessao();
    if (!col) return this.sessaoLocal.get(chave) || null;
    const doc = await col.findOne({ _id: chave });
    return doc ? doc.valor : null;
  }
  async gravarSessao(chave, valor) {
    const col = this.colSessao();
    if (!col) { this.sessaoLocal.set(chave, valor); return; }
    await col.updateOne({ _id: chave },
      { $set: { valor } }, { upsert: true });
  }
  async apagarSessao() {
    const col = this.colSessao();
    if (!col) { this.sessaoLocal.clear(); return; }
    await col.deleteMany({});
  }
  async authState(baileys) {
    const { BufferJSON, initAuthCreds, proto } = baileys;
    const ler = async (chave) => {
      const bruto = await this.lerSessao(chave);
      return bruto ? JSON.parse(bruto, BufferJSON.reviver) : null;
    };
    const gravar = (chave, valor) =>
      this.gravarSessao(chave,
        JSON.stringify(valor, BufferJSON.replacer));
    const creds = (await ler("creds")) || initAuthCreds();
    return {
      state: {
        creds,
        keys: {
          get: async (tipo, ids) => {
            const saida = {};
            for (const id of ids) {
              let valor = await ler(tipo + "-" + id);
              if (tipo === "app-state-sync-key" && valor)
                valor = proto.Message.AppStateSyncKeyData
                  .fromObject(valor);
              saida[id] = valor;
            }
            return saida;
          },
          set: async (dados) => {
            for (const tipo of Object.keys(dados))
              for (const id of Object.keys(dados[tipo])) {
                const valor = dados[tipo][id];
                if (valor) await gravar(tipo + "-" + id, valor);
              }
          },
        },
      },
      saveCreds: () => gravar("creds", creds),
    };
  }
  async gerarQr() {
    const config = await this.lerConfig();
    if (!numeroValido(config.numero_bot) ||
        !numeroValido(config.numero_dono))
      return { erro: "salva o número do bot e o do dono primeiro" };
    if (this.estado === "conectado")
      return { erro: "já está conectado; despareia pra parear de novo" };
    if (this.ligando && this.estado === "esperando")
      return this.status();
    await this.ligar();
    // Espera o QR chegar (ou conectar direto da sessao).
    for (let i = 0; i < 40 && this.estado !== "conectado" &&
         !this.qrTexto; i++)
      await new Promise((r) => setTimeout(r, 500));
    if (!this.qrTexto && this.estado !== "conectado")
      return { erro: "o QR demorou; toca em Gerar QR code de novo" };
    return this.status();
  }
  async ligar() {
    if (this.ligando) return;
    this.ligando = true;
    try {
      if (this.motorFalso) {
        this.estado = "esperando";
        this.qrTexto = "qr-de-teste-local-nao-pareia-nada";
        this.qrEm = Date.now();
        return;
      }
      const baileys = await import("@whiskeysockets/baileys");
      const { state, saveCreds } = await this.authState(baileys);
      const sock = baileys.makeWASocket({
        auth: state,
        printQRInTerminal: false,
        browser: ["Diamante Black", "Chrome", "1.0"],
        syncFullHistory: false,
        markOnlineOnConnect: false,
      });
      this.sock = sock;
      this.estado = "esperando";
      sock.ev.on("creds.update", saveCreds);
      sock.ev.on("connection.update", (u) => {
        if (u.qr) {
          this.qrTexto = u.qr;
          this.qrEm = Date.now();
          this.estado = "esperando";
        }
        if (u.connection === "open") {
          this.estado = "conectado";
          this.qrTexto = null;
          this.ligando = false;
        }
        if (u.connection === "close") {
          const codigo = u.lastDisconnect &&
            u.lastDisconnect.error &&
            u.lastDisconnect.error.output &&
            u.lastDisconnect.error.output.statusCode;
          this.sock = null;
          this.ligando = false;
          this.qrTexto = null;
          if (codigo === baileys.DisconnectReason.loggedOut) {
            this.estado = "desconectado";
            this.apagarSessao().catch(() => {});
          } else if (this.estado === "conectado") {
            // Caiu depois de conectado: tenta voltar sozinho
            // com a sessao guardada, sem QR novo.
            this.estado = "esperando";
            setTimeout(() => this.ligar().catch(() => {}), 3000);
          } else {
            this.estado = "desconectado";
          }
        }
      });
      sock.ev.on("messages.upsert", (evento) => {
        this.receber(evento).catch(() => {});
      });
    } catch (erro) {
      this.ligando = false;
      this.estado = "desconectado";
      throw new Error("não consegui ligar o WhatsApp agora");
    }
  }
  // Retoma sessao guardada ao subir a casa, se ja pareado.
  async retomar() {
    if (this.motorFalso) return;
    const creds = await this.lerSessao("creds").catch(() => null);
    if (creds) this.ligar().catch(() => {});
  }
  async desparear() {
    try {
      if (this.sock && this.sock.logout) await this.sock.logout();
    } catch { /* ja desconectado */ }
    try {
      if (this.sock && this.sock.end) this.sock.end(undefined);
    } catch { /* idem */ }
    this.sock = null;
    this.ligando = false;
    this.qrTexto = null;
    this.estado = "desconectado";
    await this.apagarSessao();
    return { ok: true, estado: this.estado };
  }
  textoDaMensagem(msg) {
    const m = (msg && msg.message) || {};
    return m.conversation ||
      (m.extendedTextMessage && m.extendedTextMessage.text) || "";
  }
  // Primeira fase: so privado do dono responde, pelo chat
  // que ja existe. Grupo/comum: conta e nao guarda nada.
  // Um trabalho por vez: mensagens entram numa fila serial,
  // com espera humana antes de responder. So responde quem
  // chamou; nunca manda mensagem pra quem nao chamou.
  receber(evento) {
    this.fila = this.fila
      .then(() => this.receberUm(evento))
      .catch(() => {});
    return this.fila;
  }
  async esperarRitmoHumano() {
    const ms = this.esperaMs !== null ? this.esperaMs
      : 1500 + Math.floor(Math.random() * 2500);
    if (ms > 0) await new Promise((r) => setTimeout(r, ms));
  }
  async receberUm(evento) {
    const config = await this.lerConfig();
    for (const msg of (evento && evento.messages) || []) {
      if (!msg.message || (msg.key && msg.key.fromMe)) continue;
      const remetente = (msg.key && msg.key.remoteJid) || "";
      const ehGrupo = remetente.endsWith("@g.us");
      const quem = reconhecer(
        ehGrupo && msg.key.participant
          ? msg.key.participant : remetente,
        config.numero_dono);
      if (ehGrupo) { this.contagem.grupo++; continue; }
      if (!quem.ehDono) { this.contagem.comum++; continue; }
      this.contagem.dono++;
      const texto = this.textoDaMensagem(msg).trim();
      if (!texto || !this.sock) continue;
      const resultado = await this.responder(texto, "so_pai");
      const resposta = resultado && resultado.resposta;
      if (resposta) {
        await this.esperarRitmoHumano();
        await this.sock.sendMessage(remetente, { text: resposta });
      }
    }
  }
}

module.exports = { WhatsAppDiamante, reconhecer, soDigitos,
  numeroValido };
