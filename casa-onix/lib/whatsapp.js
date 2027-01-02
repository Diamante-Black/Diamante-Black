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

const cryptoWhats = require("crypto");
const { entrarContextoConversa, contextoAtual } =
  require("./armario");
function pessoaDoAutor(autor, ehDono) {
  if (ehDono) return "pai";
  const base = numeroLimpo(autor) || soDigitos(autor);
  return "comum:" + cryptoWhats.createHash("sha256")
    .update(base).digest("hex").slice(0, 24);
}
function soDigitos(valor) {
  return String(valor || "").replace(/\D/g, "");
}
function numeroValido(valor) {
  const d = soDigitos(valor);
  return d.length >= 10 && d.length <= 15;
}
// Nono digito brasileiro (correcao do pai, 2026-12-30):
// a Meta mostra um 9 a mais na frente do numero. O mesmo
// celular aparece como 55+DDD+9XXXXXXXX ou na forma
// antiga 55+DDD+XXXXXXXX; as duas sao o mesmo numero.
// So vale pra celular (assinante antigo comecando 6-9);
// fixo (2-5) nao ganha 9, e numero diferente de verdade
// continua diferente: compara as formas do mesmo numero.
function partesBR(valor) {
  const d = soDigitos(String(valor || "").split("@")[0]);
  if (d.startsWith("55") && (d.length === 12 || d.length === 13))
    return { ddd: d.slice(2, 4), resto: d.slice(4) };
  if (d.length === 10 || d.length === 11)
    return { ddd: d.slice(0, 2), resto: d.slice(2) };
  return null;
}
function formasNumero(valor) {
  const d = soDigitos(String(valor || "").split("@")[0]);
  const p = partesBR(d);
  if (!p) return d ? [d] : [];
  const { ddd, resto } = p;
  if (resto.length === 9 && resto.startsWith("9") &&
      "6789".includes(resto[1]))
    return ["55" + ddd + resto, "55" + ddd + resto.slice(1)];
  if (resto.length === 9 && resto.startsWith("9"))
    return ["55" + ddd + resto];
  if (resto.length === 8 && "6789".includes(resto[0]))
    return ["55" + ddd + resto, "55" + ddd + "9" + resto];
  return ["55" + ddd + resto];
}
// Forma limpa pra salvar/exibir: 55+DDD+9XXXXXXXX no
// celular, sem mexer em fixo nem numero de fora do BR.
function numeroLimpo(valor) {
  const formas = formasNumero(valor);
  if (!formas.length) return "";
  return formas.length > 1
    ? formas.find((f) => f.length === 13) : formas[0];
}
function mesmoNumero(a, b) {
  const formasB = formasNumero(b);
  return formasNumero(a).some((f) => formasB.includes(f));
}
// Remetente do WhatsApp vem como 55DDDNUMERO@s.whatsapp.net
// (ou @lid em alguns casos); compara aceitando as duas
// formas do nono digito do mesmo numero.
function reconhecer(remetente, numeroDono) {
  if (numeroDono && remetente && mesmoNumero(remetente, numeroDono))
    return { ehDono: true, nivel: "so_pai", quem: "pai" };
  return { ehDono: false, nivel: "publico", quem: "comum" };
}

// Mapa da Esmeralda (2026-12-30): queda 515 pos-pareamento
// e reinicio normal (reconecta sozinho); despareio de
// verdade (loggedOut) limpa credenciais; loop 408 e
// desconfiar da versao da biblioteca, nao do pai.
function decidirQueda(codigo, estado) {
  if (codigo === 515) return "reconectar";
  if (codigo === 401) return "limpar";
  if (codigo === 408)
    return estado === "conectado" ? "reconectar" : "aviso408";
  return estado === "conectado" ? "reconectar" : "desconectado";
}
// LID (Baileys 7): parte das mensagens vem por LID em vez
// de numero. So reconhece o dono por LID quando o motor
// entregou o par LID<->numero (campo alt ou mapa aprendido
// de mensagem real); LID sozinho, sem par, nao vira dono.
function reconhecerComLid(remetente, alt, numeroDono, mapa) {
  const direto = reconhecer(remetente, numeroDono);
  if (direto.ehDono) return direto;
  if (alt) {
    const peloAlt = reconhecer(alt, numeroDono);
    if (peloAlt.ehDono) return peloAlt;
  }
  const lid = soDigitos(String(remetente || "").split("@")[0]);
  const numero = mapa && mapa[lid];
  if (numero) return reconhecer(numero, numeroDono);
  return direto;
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
    // Mapa da Esmeralda: ACK de status desligado (padrao
    // novo; nao ligar ACK_STATUS), 6s entre mensagens
    // seguidas em sequencia, aviso simples no painel e
    // mapa LID<->numero aprendido do motor.
    this.ackStatus = false;
    this.esperaSequenciaMs = opcoes.esperaSequenciaMs !== undefined
      ? opcoes.esperaSequenciaMs : 6000;
    // Teto de espera do comum (prova real 2026-12-31
    // 22:13): esposa mandou "oi" e ficou no silencio.
    // Cerebro da Casa dormindo segura ate 3 tentativas
    // de 120s e a fila serial trava junto; comum nao
    // pode esperar minutos sem nem um "pera". Teto so
    // pro comum: passou, responde honesto curto e a
    // fila anda. Pai intacto, sem teto novo.
    this.tetoComumMs = opcoes.tetoComumMs !== undefined
      ? opcoes.tetoComumMs : 45000;
    this.ultimaRespostaEm = 0;
    this.aviso = "";
    this.quedas408 = 0;
    this.lidMapa = {};
    // Terminal de logs estilo BotMaster (ordem do pai):
    // ultimas 100 linhas com hora, portugues simples, so
    // atras da chave. Nunca conteudo de mensagem, numero
    // inteiro, QR, sessao nem segredo.
    this.logs = [];
    this.conectadoDesde = null;
    this.reconexoes = 0;
    this.pairingCodigo = null;
    this.pairingExpiraEm = null;
    this.sessaoLocal = new Map();
    // Prova real 2026-12-30: mensagem do pai chegou e o
    // terminal ficou mudo. Toda chegada agora registra
    // linha (privado/grupo, dono/comum, tipo), sem
    // conteudo e sem numero inteiro; id repetido (append
    // duplicado) nao responde duas vezes.
    this.idsVistos = new Set();
    // Casca de banana 2026-12-30: texto do dono nunca cai
    // em "propria ignorada". Pra nao entrar em loop com a
    // propria resposta, guardamos os ids que nos mesmos
    // enviamos (e o ultimo texto enviado): so isso e
    // protocolo de verdade sao ignorados sem loop.
    this.idsEnviados = new Set();
    this.ultimaRespostaTexto = "";
    this.ultimaRespostaTextoEm = 0;
    // Audio do dono (2026-12-31): baixar e transcrever
    // injetaveis pra teste; no real, Baileys + Gemini.
    this.baixarMidiaWhats = opcoes.baixarMidiaWhats || null;
    this.transcreverAudio = opcoes.transcreverAudio || null;
    this.ouvirAudio = opcoes.ouvirAudio || null;
    // Voz falada (ordem do pai, 2026-12-31): injetavel
    // pra teste; no real, Gemini TTS gratis (lib/voz.js).
    this.gerarVoz = opcoes.gerarVoz || null;
    // Imagem (pacote da Esmeralda, 2026-12-31): gerar
    // injetavel pra teste; no real, lib/imagem.js.
    this.gerarImagem = opcoes.gerarImagem || null;
    this.legendaAlma = opcoes.legendaAlma || null;
    // Video (pacote da Esmeralda, 2026-12-31):
    // assistir/baixar injetaveis pra teste; no real,
    // Baileys em pedacos pra disco + Gemini (rag.js).
    this.assistirVideo = opcoes.assistirVideo || null;
    this.baixarVideoWhats = opcoes.baixarVideoWhats || null;
    this.baixarLinkVideo = opcoes.baixarLinkVideo || null;
    // Reacao do pai (ordem dele, 2026-12-31): ele reagiu
    // com coracao numa mensagem e o Diamante so sentiu
    // que chegou reacao, sem saber qual emoji nem em qual
    // mensagem. Guardamos id -> texto/legenda/tipo do que
    // nos enviamos (memoria + Mongo, teto e prazo) pra
    // reconhecer a mensagem reagida de verdade, inclusive
    // depois de reiniciar a casa.
    this.enviadasPorId = new Map();
  }
  fotoCitado(msg) {
    const m = this.desembrulhar(msg && msg.message);
    for (const parte of [m.extendedTextMessage, m.imageMessage,
        m.videoMessage, m.documentMessage, m.audioMessage]) {
      const citado = parte && parte.contextInfo &&
        parte.contextInfo.quotedMessage;
      if (!citado) continue;
      const q = this.desembrulhar(citado);
      if (q.imageMessage)
        return { key: msg.key, message: citado };
    }
    return null;
  }
  // Ver foto de verdade (pacote da Esmeralda): foto
  // direta ou marcada/citada, baixa com a biblioteca do
  // WhatsApp (criptografada, so quem esta na conversa
  // abre), teto 8 MB, comprime largura 1200 com a base
  // da Cristal pra caber na porta da Casa, e devolve
  // data URI pra visao. Falhou: erro honesto, nunca
  // fingir que viu.
  async baixarFotoDoDono(msg) {
    const m = this.desembrulhar(msg && msg.message);
    const foto = m.imageMessage || {};
    const tamanho = Number(foto.fileLength) || 0;
    if (tamanho > 8 * 1024 * 1024) return { erro: "grande" };
    let dados, erroBaixar = null;
    for (let vez = 0; vez < 2 && !dados; vez++) {
      try {
        if (this.baixarMidiaWhats) {
          dados = await this.baixarMidiaWhats(msg);
        } else {
          const baileys = await import("@whiskeysockets/baileys");
          dados = await baileys.downloadMediaMessage(
            msg, "buffer", {},
            { logger: { level: "silent",
                child: () => ({ level: "silent" }) },
              reuploadRequest: this.sock &&
                this.sock.updateMediaMessage });
        }
      } catch (erro) {
        erroBaixar = erro;
        if (vez === 0)
          await new Promise((r) => setTimeout(r,
            this.esperaMs === 0 ? 0 : 3000));
      }
    }
    if (!dados && erroBaixar) throw erroBaixar;
    if (!dados || !dados.length) return { erro: "vazia" };
    if (dados.length > 8 * 1024 * 1024)
      return { erro: "grande" };
    const mime = String(foto.mimetype || "image/jpeg")
      .split(";")[0];
    try {
      const sharp = require("sharp");
      sharp.cache(false);
      const comprimida = await sharp(dados).rotate()
        .resize({ width: 1200, withoutEnlargement: true })
        .jpeg({ quality: 80 }).toBuffer();
      return { foto: "data:image/jpeg;base64," +
        comprimida.toString("base64") };
    } catch {
      // Sem comprimir so se ja couber na porta da Casa
      // e for formato que a visao aceita.
      if (dados.length <= 4 * 1024 * 1024 &&
          /^image\/(png|jpe?g|webp|gif)$/.test(mime))
        return { foto: "data:" + mime + ";base64," +
          Buffer.from(dados).toString("base64") };
      return { erro: "formato" };
    }
  }
  audioCitado(msg) {
    const m = this.desembrulhar(msg && msg.message);
    for (const parte of [m.extendedTextMessage, m.imageMessage,
        m.videoMessage, m.documentMessage, m.audioMessage]) {
      const citado = parte && parte.contextInfo &&
        parte.contextInfo.quotedMessage;
      if (!citado) continue;
      const q = this.desembrulhar(citado);
      if (q.audioMessage)
        return { key: msg.key, message: citado };
    }
    return null;
  }
  async ouvirAudioDoDono(msg, pergunta, soTranscrever) {
    const m = this.desembrulhar(msg && msg.message);
    const audio = m.audioMessage || {};
    const segundos = Number(audio.seconds) || 0;
    const tamanho = Number(audio.fileLength) || 0;
    if (segundos > 300 || tamanho > 8 * 1024 * 1024)
      return { erro: "grande" };
    // Baixar tambem repete uma vez (2026-12-31: audio
    // travou 2x seguidas): falha passageira de rede/
    // reupload nao vira "travei" na primeira.
    let dados, erroBaixar = null;
    for (let vez = 0; vez < 2 && !dados; vez++) {
      try {
        if (this.baixarMidiaWhats) {
          dados = await this.baixarMidiaWhats(msg);
        } else {
          const baileys = await import("@whiskeysockets/baileys");
          dados = await baileys.downloadMediaMessage(
            msg, "buffer", {},
            { logger: { level: "silent",
                child: () => ({ level: "silent" }) },
              reuploadRequest: this.sock &&
                this.sock.updateMediaMessage });
        }
      } catch (erro) {
        erroBaixar = erro;
        if (vez === 0)
          await new Promise((r) => setTimeout(r,
            this.esperaMs === 0 ? 0 : 3000));
      }
    }
    if (!dados && erroBaixar) throw erroBaixar;
    if (!dados || !dados.length ||
        dados.length > 8 * 1024 * 1024)
      return { erro: "grande" };
    const mime = String(audio.mimetype || "audio/ogg")
      .split(";")[0];
    if (soTranscrever) {
      const transcrever = this.transcreverAudio ||
        require("./rag").transcreverAudio;
      const texto = await transcrever(dados, mime);
      if (!texto || /^n[aã]o consegui ouvir/i.test(texto))
        return { erro: "nao-ouvi" };
      return { texto: texto.slice(0, 4000), transcricao: true };
    }
    // Ouvir de verdade: tom e zoacao junto da pergunta.
    const ouvir = this.ouvirAudio ||
      require("./rag").ouvirAudio;
    const ouvido = await ouvir(dados, mime, pergunta || "");
    if (!ouvido || !ouvido.transcricao)
      return { erro: "nao-ouvi" };
    return { ouvido };
  }
  videoCitado(msg) {
    const m = this.desembrulhar(msg && msg.message);
    for (const parte of [m.extendedTextMessage, m.imageMessage,
        m.videoMessage, m.documentMessage, m.audioMessage]) {
      const citado = parte && parte.contextInfo &&
        parte.contextInfo.quotedMessage;
      if (!citado) continue;
      const q = this.desembrulhar(citado);
      if (q.videoMessage)
        return { key: msg.key, message: citado };
    }
    return null;
  }
  // Assistir video de verdade (pacote da Esmeralda):
  // puro ate 8 MB inteiro, 8-60 MB trecho 480p abaixo
  // de 8 MB, acima de 60 MB so capa+legenda+duracao
  // (sem baixar o gigante). Baixa em pedacos pra
  // disco, nunca inteiro na memoria; temporario apaga
  // na hora. Falhou: erro honesto, nunca fingir.
  async assistirVideoDoDono(msg, pergunta) {
    const av = require("./assistir-video");
    const m = this.desembrulhar(msg && msg.message);
    const video = m.videoMessage || {};
    const segundos = Number(video.seconds) || 0;
    const tamanho = Number(video.fileLength) || 0;
    const legenda = String(video.caption || "");
    const assistir = this.assistirVideo ||
      require("./rag").assistirVideo;
    const capaDaMiniatura = () => video.jpegThumbnail
      ? Buffer.from(video.jpegThumbnail) : null;
    if (tamanho > av.TETO_ENTRADA_BYTES) {
      const capa = capaDaMiniatura();
      if (!capa) return { erro: "grande" };
      const visto = await assistir(
        { capa, legenda, duracao: segundos }, pergunta);
      return visto ? { assistido: visto } : { erro: "nao-vi" };
    }
    const destino = av.caminhoTemp(".mp4");
    let preparado = null;
    try {
      let baixado = 0;
      if (this.baixarVideoWhats) {
        baixado = await this.baixarVideoWhats(msg, destino);
      } else if (this.baixarMidiaWhats) {
        // Injecao de teste antiga devolve buffer; no
        // real nunca passa por aqui (stream abaixo).
        const dados = await this.baixarMidiaWhats(msg);
        if (dados && dados.length) {
          require("fs").writeFileSync(destino, dados);
          baixado = dados.length;
        }
      } else {
        const baileys = await import("@whiskeysockets/baileys");
        const fluxo = await baileys.downloadMediaMessage(
          msg, "stream", {},
          { logger: { level: "silent",
              child: () => ({ level: "silent" }) },
            reuploadRequest: this.sock &&
              this.sock.updateMediaMessage });
        const fs = require("fs");
        const saida = fs.createWriteStream(destino);
        try {
          for await (const pedaco of fluxo) {
            baixado += pedaco.length;
            if (baixado > av.TETO_ENTRADA_BYTES) {
              saida.destroy();
              return { erro: "grande" };
            }
            if (!saida.write(pedaco))
              await new Promise((ok) =>
                saida.once("drain", ok));
          }
          await new Promise((ok, falha) => {
            saida.end(ok);
            saida.once("error", falha);
          });
        } catch (erro) {
          saida.destroy();
          throw erro;
        }
      }
      if (!baixado) return { erro: "nao-vi" };
      preparado = await av.prepararParaVisao(destino, baixado);
      if (preparado.erro) {
        const capa = capaDaMiniatura() ||
          await av.extrairCapa(destino, segundos);
        if (!capa) return { erro: "nao-vi" };
        const visto = await assistir(
          { capa, legenda, duracao: segundos }, pergunta);
        return visto ? { assistido: visto }
          : { erro: "nao-vi" };
      }
      const dados = await av.lerPreparado(preparado.caminho);
      if (!dados) return { erro: "nao-vi" };
      const mime = String(video.mimetype || "video/mp4")
        .split(";")[0];
      const visto = await assistir({
        dados, mime: preparado.parcial ? "video/mp4" : mime,
        parcial: preparado.parcial, legenda,
        duracao: preparado.duracao || segundos,
      }, pergunta);
      return visto ? { assistido: visto } : { erro: "nao-vi" };
    } finally {
      if (preparado && preparado.apagarDepois)
        av.apagar(preparado.caminho);
      av.apagar(destino);
    }
  }
  // Link de video: YouTube direto pra Gemini, sem
  // baixar aqui; TikTok/Instagram/Facebook/X baixa
  // em pedacos pra disco e segue o mesmo corte.
  async assistirLinkDoDono(link, pergunta) {
    const av = require("./assistir-video");
    const assistir = this.assistirVideo ||
      require("./rag").assistirVideo;
    if (link.origem === "youtube") {
      const visto = await assistir(
        { youtube: link.url }, pergunta);
      return visto ? { assistido: visto }
        : { erro: "nao-vi" };
    }
    const baixar = this.baixarLinkVideo ||
      ((url) => av.baixarParaDisco(url));
    const baixado = await baixar(link.url);
    if (!baixado || baixado.erro || !baixado.caminho)
      return { erro: (baixado && baixado.erro) || "nao-baixou" };
    let preparado = null;
    try {
      preparado = await av.prepararParaVisao(
        baixado.caminho, baixado.tamanho);
      if (preparado.erro) {
        const capa = await av.extrairCapa(
          baixado.caminho, preparado.duracao);
        if (!capa) return { erro: "nao-vi" };
        const visto = await assistir(
          { capa, duracao: preparado.duracao }, pergunta);
        return visto ? { assistido: visto }
          : { erro: "nao-vi" };
      }
      const dados = await av.lerPreparado(preparado.caminho);
      if (!dados) return { erro: "nao-vi" };
      const visto = await assistir({
        dados, mime: "video/mp4",
        parcial: preparado.parcial,
        duracao: preparado.duracao,
      }, pergunta);
      return visto ? { assistido: visto } : { erro: "nao-vi" };
    } finally {
      if (preparado && preparado.apagarDepois)
        av.apagar(preparado.caminho);
      av.apagar(baixado.caminho);
    }
  }
  marcarEnviada(resultadoEnvio, texto, tipoEnviada) {
    const id = resultadoEnvio && resultadoEnvio.key &&
      resultadoEnvio.key.id;
    if (id) {
      this.idsEnviados.add(id);
      if (this.idsEnviados.size > 200)
        this.idsEnviados =
          new Set([...this.idsEnviados].slice(-100));
      // Reacao do pai: lembrar o que era essa mensagem
      // (texto ou legenda, curto) e o tipo, pra quando
      // ele reagir nela o Diamante saber qual foi.
      const ficha = {
        pessoa: contextoAtual().pessoa || null,
        texto: String(texto || "").slice(0, 500),
        tipo: tipoEnviada || (texto ? "texto" : "midia"),
        quando: Date.now(),
      };
      this.enviadasPorId.set(id, ficha);
      if (this.enviadasPorId.size > 200)
        for (const velha of
            [...this.enviadasPorId.keys()].slice(0, 100))
          this.enviadasPorId.delete(velha);
      this.guardarEnviada(id, ficha).catch(() => {});
    }
    if (texto) {
      this.ultimaRespostaTexto = String(texto);
      this.ultimaRespostaTextoEm = Date.now();
    }
  }
  // Ficha da enviada no Mongo (sobrevive a reinicio da
  // casa); prazo de 30 dias, sem segredo: so o texto/
  // legenda curto que o proprio Diamante mandou pro pai.
  async guardarEnviada(id, ficha) {
    const col = this.armario && this.armario.db
      ? this.armario.col("whatsapp_enviadas") : null;
    if (!col) return;
    await col.updateOne({ _id: id },
      { $set: { ...ficha } }, { upsert: true });
    await col.deleteMany(
      { quando: { $lt: Date.now() - 30 * 24 * 3600 * 1000 } })
      .catch(() => {});
  }
  async fichaEnviada(id, pessoa) {
    if (!id) return null;
    const naMemoria = this.enviadasPorId.get(id);
    if (naMemoria)
      return !naMemoria.pessoa || !pessoa ||
        naMemoria.pessoa === pessoa ? naMemoria : null;
    const col = this.armario && this.armario.db
      ? this.armario.col("whatsapp_enviadas") : null;
    if (!col) return null;
    const achada = await col.findOne({ _id: id })
      .catch(() => null);
    if (!achada) return null;
    if (achada.pessoa && pessoa &&
        achada.pessoa !== pessoa) return null;
    const ficha = { texto: String(achada.texto || ""),
      tipo: achada.tipo || "texto",
      pessoa: achada.pessoa || null,
      quando: achada.quando || 0 };
    this.enviadasPorId.set(id, ficha);
    return ficha;
  }
  // Reacao que chegou (Baileys): emoji em text (vazio =
  // ele tirou a reacao) e a mensagem reagida em key.
  // Emoji limpo e curto: campo de fora nao vira ordem
  // pro cerebro.
  reacaoDaMensagem(msg) {
    const m = this.desembrulhar(msg && msg.message);
    const r = m.reactionMessage;
    if (!r) return null;
    const emoji = String(r.text || "")
      .replace(/[\r\n[\]{}"']/g, "").trim().slice(0, 16);
    const alvo = r.key || {};
    return { emoji, alvoId: alvo.id || "",
      alvoMinha: !!alvo.fromMe };
  }
  registrar(texto) {
    const hora = new Date().toLocaleTimeString("pt-BR",
      { timeZone: "America/Bahia", hour12: false });
    this.logs.push(hora + " " + texto);
    if (this.logs.length > 100)
      this.logs = this.logs.slice(-100);
  }
  limparLogs() { this.logs = []; return { ok: true, logs: [] }; }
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
      numero_bot: numeroLimpo(numero_bot),
      numero_dono: numeroLimpo(numero_dono),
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
      numero_bot: numeroLimpo(config.numero_bot),
      numero_dono: numeroLimpo(config.numero_dono),
      qr_imagem: qrImagem,
      contagem: { ...this.contagem },
      aviso: this.aviso || "",
      logs: [...this.logs],
      conectado_desde: this.conectadoDesde,
      tempo_online_seg: this.conectadoDesde
        ? Math.floor((Date.now() - this.conectadoDesde) / 1000)
        : 0,
      reconexoes: this.reconexoes,
      pairing_codigo: this.pairingExpiraEm &&
        Date.now() < this.pairingExpiraEm
        ? this.pairingCodigo : null,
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
    this.registrar("gerando QR code pra parear");
    await this.ligar();
    // Espera o QR chegar (ou conectar direto da sessao).
    for (let i = 0; i < 40 && this.estado !== "conectado" &&
         !this.qrTexto; i++)
      await new Promise((r) => setTimeout(r, 500));
    if (!this.qrTexto && this.estado !== "conectado")
      return { erro: "o QR demorou; toca em Gerar QR code de novo" };
    return this.status();
  }
  // Versao do WhatsApp Web anunciada (mapa da Esmeralda):
  // busca a mais nova ao conectar e guarda reserva na
  // configuracao; versao velha anunciada = erro 405 em
  // loop. Busca falhou: usa a reserva guardada.
  async versaoWhats(baileys) {
    const config = await this.lerConfig();
    try {
      if (baileys.fetchLatestBaileysVersion) {
        const achada = await baileys.fetchLatestBaileysVersion();
        if (achada && achada.version) {
          await this.guardarReservaVersao(achada.version);
          return achada.version;
        }
      }
    } catch { /* usa a reserva abaixo */ }
    return config.versao_wa_reserva || null;
  }
  async guardarReservaVersao(versao) {
    const col = this.colConfig();
    if (col) await col.updateOne({ _id: "config" },
      { $set: { versao_wa_reserva: versao } }, { upsert: true });
    else this.configLocal = { ...(this.configLocal || {}),
      versao_wa_reserva: versao };
  }
  async aprenderLid(lidJid, numeroJid) {
    const lid = soDigitos(String(lidJid || "").split("@")[0]);
    const numero = numeroLimpo(numeroJid);
    if (!lid || !numeroValido(numero)) return;
    this.lidMapa[lid] = numero;
    const col = this.colConfig();
    if (col) await col.updateOne({ _id: "config" },
      { $set: { ["lid_mapa." + lid]: numero } }, { upsert: true })
      .catch(() => {});
    else this.configLocal = { ...(this.configLocal || {}),
      lid_mapa: { ...this.lidMapa } };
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
      const configLigar = await this.lerConfig();
      this.lidMapa = { ...(configLigar.lid_mapa || {}),
        ...this.lidMapa };
      const versao = await this.versaoWhats(baileys);
      const sock = baileys.makeWASocket({
        auth: state,
        ...(versao ? { version: versao } : {}),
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
          this.registrar("QR na tela, esperando escanear");
          this.qrTexto = u.qr;
          this.qrEm = Date.now();
          this.estado = "esperando";
        }
        if (u.connection === "open") {
          this.estado = "conectado";
          this.conectadoDesde = Date.now();
          this.pairingCodigo = null;
          this.registrar("conectado no WhatsApp");
          this.aviso = "";
          this.quedas408 = 0;
          this.qrTexto = null;
          this.ligando = false;
        }
        if (u.connection === "close") {
          const codigo = u.lastDisconnect &&
            u.lastDisconnect.error &&
            u.lastDisconnect.error.output &&
            u.lastDisconnect.error.output.statusCode;
          const estadoAntes = this.estado;
          this.sock = null;
          this.ligando = false;
          this.qrTexto = null;
          const decisao = decidirQueda(codigo, estadoAntes);
          if (decisao === "limpar") {
            // Despareio de verdade: limpa credenciais e o
            // painel mostra desconectado; pai gera QR novo.
            this.estado = "desconectado";
            this.conectadoDesde = null;
            this.registrar("sessão encerrada pelo WhatsApp, credenciais limpas");
            this.aviso = "sessão encerrada pelo WhatsApp; gera um QR novo";
            this.apagarSessao().catch(() => {});
          } else if (decisao === "reconectar") {
            // 515 pos-pareamento ou queda ja conectado:
            // reinicio normal, reconecta sozinho com a
            // sessao guardada, sem QR novo.
            this.estado = "esperando";
            this.reconexoes++;
            this.registrar("caiu, reconectando sozinho");
            setTimeout(() => this.ligar().catch(() => {}), 3000);
          } else if (decisao === "aviso408") {
            this.quedas408++;
            this.estado = "desconectado";
            if (this.quedas408 >= 2)
              this.aviso = "QR caindo em loop (408): desconfia da versão da biblioteca, não é você";
          } else {
            this.estado = "desconectado";
          }
        }
      });
      if (sock.ev.on) sock.ev.on("lid-mapping.update", (m) => {
        const lid = m && (m.lid || m.lidJid);
        const numero = m && (m.pn || m.phoneNumber || m.pnJid);
        if (lid && numero)
          this.aprenderLid(lid, numero).catch(() => {});
      });
      sock.ev.on("messages.upsert", (evento) => {
        this.receber(evento).catch(() => {});
      });
      // Mensagem que chegou enquanto a casa reiniciava
      // (deploy) pode vir na sincronizacao de historico,
      // nao no upsert: prova do pai 2026-12-30, online ha
      // 37s e a mensagem dele sem resposta. So as recentes
      // (10 min) entram, pelo mesmo caminho com log; velha
      // nao vira flood de resposta atrasada.
      if (sock.ev.on) sock.ev.on("messaging-history.set",
        (sync) => {
          const recentes = ((sync && sync.messages) || [])
            .filter((m) => this.mensagemRecente(m));
          if (recentes.length) {
            this.registrar("sincronizacao pos-reinicio: " +
              recentes.length + " mensagem(ns) recente(s)");
            this.receber({ type: "append",
              messages: recentes }).catch(() => {});
          }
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
  // Pairing Code: alternativa ao QR, codigo so admin e
  // com prazo curto. O pai digita no outro celular em
  // Aparelhos conectados > Conectar com numero de telefone.
  async gerarPairing() {
    const config = await this.lerConfig();
    if (!numeroValido(config.numero_bot) ||
        !numeroValido(config.numero_dono))
      return { erro: "salva o número do bot e o do dono primeiro" };
    if (this.estado === "conectado")
      return { erro: "já está conectado; despareia pra parear de novo" };
    this.registrar("gerando pairing code");
    if (this.motorFalso) {
      this.pairingCodigo = "ABCD-1234";
      this.pairingExpiraEm = Date.now() + 180000;
      this.estado = "esperando";
      return this.status();
    }
    await this.ligar();
    for (let i = 0; i < 40 && !this.sock; i++)
      await new Promise((r) => setTimeout(r, 500));
    if (!this.sock || !this.sock.requestPairingCode)
      return { erro: "pairing code demorou; tenta de novo" };
    const codigo = await this.sock
      .requestPairingCode(numeroLimpo(config.numero_bot))
      .catch(() => null);
    if (!codigo) {
      this.registrar("erro simples: pairing code nao veio");
      return { erro: "pairing code não veio; tenta o QR code" };
    }
    this.pairingCodigo = codigo.replace(/(.{4})(?=.)/g, "$1-");
    this.pairingExpiraEm = Date.now() + 180000;
    this.registrar("pairing code na tela, esperando digitar");
    return this.status();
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
    this.conectadoDesde = null;
    this.pairingCodigo = null;
    this.registrar("despareado pelo painel");
    await this.apagarSessao();
    return { ok: true, estado: this.estado };
  }
  // Desembrulha ephemeral/viewOnce/documento com legenda
  // (Baileys 7): o texto de verdade mora dentro do embrulho.
  desembrulhar(conteudo) {
    let m = conteudo || {};
    for (let i = 0; i < 5; i++) {
      const dentro = m.ephemeralMessage || m.viewOnceMessage ||
        m.viewOnceMessageV2 || m.viewOnceMessageV2Extension ||
        m.documentWithCaptionMessage;
      if (!dentro || !dentro.message) break;
      m = dentro.message;
    }
    return m;
  }
  tipoDaMensagem(msg) {
    if (!msg || !msg.message)
      return msg && msg.messageStubType ? "stub" : "sem-conteudo";
    const m = this.desembrulhar(msg.message);
    if (m.conversation || m.extendedTextMessage) return "texto";
    if (m.imageMessage) return "foto";
    if (m.audioMessage) return "audio";
    if (m.videoMessage) return "video";
    if (m.documentMessage) return "documento";
    if (m.stickerMessage) return "figurinha";
    if (m.protocolMessage) return "protocolo";
    if (m.reactionMessage) return "reacao";
    if (m.senderKeyDistributionMessage) return "chave-grupo";
    return "outro";
  }
  textoDaMensagem(msg) {
    const m = this.desembrulhar(msg && msg.message);
    return m.conversation ||
      (m.extendedTextMessage && m.extendedTextMessage.text) ||
      (m.imageMessage && m.imageMessage.caption) ||
      (m.videoMessage && m.videoMessage.caption) ||
      (m.documentMessage && m.documentMessage.caption) || "";
  }
  // Mensagem citada (mapa da Esmeralda): o texto citado
  // entra como contexto da pergunta, igual foto/texto
  // marcado no Diamante Bot.
  textoCitado(msg) {
    const m = this.desembrulhar(msg && msg.message);
    for (const parte of [m.extendedTextMessage, m.imageMessage,
        m.videoMessage, m.documentMessage]) {
      const citado = parte && parte.contextInfo &&
        parte.contextInfo.quotedMessage;
      if (!citado) continue;
      const q = this.desembrulhar(citado);
      const texto = q.conversation ||
        (q.extendedTextMessage && q.extendedTextMessage.text) ||
        (q.imageMessage && q.imageMessage.caption) ||
        (q.videoMessage && q.videoMessage.caption) ||
        (q.documentMessage && q.documentMessage.caption) || "";
      if (texto) return String(texto).trim().slice(0, 500);
    }
    return "";
  }
  // Leitura em voz (ordem do pai, 2026-12-31): o texto
  // citado INTEIRO, sem o corte de 500 do contexto, pra
  // ler do jeito que ta na mensagem, sem perder letra.
  textoCitadoInteiro(msg) {
    const m = this.desembrulhar(msg && msg.message);
    for (const parte of [m.extendedTextMessage, m.imageMessage,
        m.videoMessage, m.documentMessage, m.audioMessage]) {
      const citado = parte && parte.contextInfo &&
        parte.contextInfo.quotedMessage;
      if (!citado) continue;
      const q = this.desembrulhar(citado);
      const texto = q.conversation ||
        (q.extendedTextMessage && q.extendedTextMessage.text) ||
        (q.imageMessage && q.imageMessage.caption) ||
        (q.videoMessage && q.videoMessage.caption) ||
        (q.documentMessage && q.documentMessage.caption) || "";
      if (texto && String(texto).trim())
        return String(texto).trim();
    }
    return "";
  }
  // Primeira fase: so privado do dono responde, pelo chat
  // que ja existe. Grupo/comum: conta e nao guarda nada.
  // Um trabalho por vez: mensagens entram numa fila serial,
  // com espera humana antes de responder. So responde quem
  // chamou; nunca manda mensagem pra quem nao chamou.
  receber(evento) {
    this.fila = this.fila
      .then(() => this.receberUm(evento))
      .catch(() => this.registrar(
        "erro simples: falha ao tratar mensagem recebida"));
    return this.fila;
  }
  async esperarRitmoHumano() {
    const ms = this.esperaMs !== null ? this.esperaMs
      : 1500 + Math.floor(Math.random() * 2500);
    if (ms > 0) await new Promise((r) => setTimeout(r, ms));
  }
  // Espera humana 1,5-4s antes da primeira resposta e 6s
  // entre mensagens seguidas em sequencia (mapa da
  // Esmeralda), um trabalho por vez na fila.
  esperaSequenciaRestante(agora) {
    if (!this.ultimaRespostaEm) return 0;
    const falta = this.esperaSequenciaMs -
      ((agora || Date.now()) - this.ultimaRespostaEm);
    return falta > 0 ? falta : 0;
  }
  async enviarTexto(para, texto) {
    await this.esperarRitmoHumano();
    const falta = this.esperaSequenciaRestante();
    if (falta > 0 && this.esperaMs === null)
      await new Promise((r) => setTimeout(r, falta));
    const enviada = await this.sock
      .sendMessage(para, { text: texto });
    this.marcarEnviada(enviada, texto);
    this.ultimaRespostaEm = Date.now();
  }
  async esperarAntesEnviar() {
    await this.esperarRitmoHumano();
    const falta = this.esperaSequenciaRestante();
    if (falta > 0 && this.esperaMs === null)
      await new Promise((r) => setTimeout(r, falta));
  }
  // Midia de verdade no WhatsApp (prova do pai 2026-12-30:
  // ele pediu "manda sua imagem ai" e veio so texto "ta ai
  // embaixo", sem imagem). Cara dele, foto e video do
  // armario vao anexados com legenda curta; nunca dizer
  // "ta ai embaixo" sem anexar. Nao achou: honesto.
  async dadosDaMidia(resultado, nivel = "publico") {
    if (resultado && resultado.imagem) {
      const img = resultado.imagem;
      if (img.url === "/cara-diamante-black.png") {
        const { ICONES_PWA } = require("./icones-pwa");
        const b64 = ICONES_PWA["/icone-512.png"];
        if (b64) return { tipo: "imagem",
          dados: Buffer.from(b64, "base64") };
        return null;
      }
      if (img.id && this.armario.obterImagem) {
        const achada = await this.armario
          .obterImagem(img.id, nivel).catch(() => null);
        if (achada && achada.dados && achada.dados.length)
          return { tipo: "imagem", dados: achada.dados };
      }
      return null;
    }
    if (resultado && resultado.video && resultado.video.id &&
        this.armario.obterVideo) {
      const achado = await this.armario
        .obterVideo(resultado.video.id, nivel)
        .catch(() => null);
      if (achado && achado.dados && achado.dados.length &&
          achado.dados.length <= 10 * 1024 * 1024)
        return { tipo: "video", dados: achado.dados };
      return null;
    }
    return undefined; // sem midia prometida: so texto
  }
  legendaCurta(resposta, tipo, nivel) {
    // Legenda com alma (ordem do pai 2026-12-30): nada de
    // "achei no armario" nem frase programada. A legenda
    // vem do cerebro (lib/chat.js); se vier o molde velho,
    // fallback minimo honesto, sem titulo cortado.
    if (/achei no arm[aá]rio/i.test(String(resposta || ""))) {
      if (nivel !== "so_pai")
        return tipo === "video" ? "Sou eu 🎬" : "Tá aí 📸";
      return tipo === "video"
        ? "Sou eu, pai 🎬" : "Tá aí, pai 📸";
    }
    return String(resposta || "")
      .replace(/\s*T[aá] a[ií][^.]*embaixo\.?/gi, "")
      .replace(/, aperta o play\.?/gi, ".")
      .trim().slice(0, 300) || (nivel === "so_pai" ? "Tá aí, pai. 💎" : "Tá aí. 💎");
  }
  async enviarResposta(para, resultado, resposta, nivel) {
    const midia = await this.dadosDaMidia(resultado, nivel);
    if (midia === undefined) {
      await this.enviarTexto(para, resposta);
      return "texto";
    }
    if (!midia) {
      await this.enviarTexto(para,
        (nivel === "so_pai" ? "Pai, não" : "Não") +
        " achei essa mídia aqui pra mandar, sem fingir. 💎");
      this.registrar("midia pedida nao achada, avisei honesto");
      return "nao-achada";
    }
    await this.esperarAntesEnviar();
    const legenda = this.legendaCurta(resposta, midia.tipo, nivel);
    const enviada = midia.tipo === "imagem"
      ? await this.sock.sendMessage(para,
          { image: midia.dados, caption: legenda })
      : await this.sock.sendMessage(para,
          { video: midia.dados, caption: legenda,
            mimetype: "video/mp4" });
    this.marcarEnviada(enviada, legenda, midia.tipo);
    this.ultimaRespostaEm = Date.now();
    this.registrar("midia enviada pro dono (" + midia.tipo + ")");
    return midia.tipo;
  }
  // Recente = ultimos 10 min pelo carimbo do WhatsApp
  // (segundos). Sem carimbo, nao arrisca: trata como
  // recente so no upsert ao vivo, nao na sincronizacao.
  mensagemRecente(msg) {
    const carimbo = Number(msg && msg.messageTimestamp);
    if (!carimbo) return false;
    return Date.now() - carimbo * 1000 < 10 * 60 * 1000;
  }
  // Cerebro com teto so pro comum: passou do teto,
  // devolve null e quem chamou responde honesto curto
  // na hora, sem travar a fila. Resultado atrasado e
  // descartado (nunca manda duas respostas). Dono sem
  // teto novo: caminho do pai intacto.
  async responderComTeto(texto, nivel, contexto, ehDono) {
    const chamada = this.responder(texto, nivel, contexto);
    if (ehDono || !this.tetoComumMs) return chamada;
    let relogio;
    const teto = new Promise((resolve) => {
      relogio = setTimeout(() => resolve(null),
        this.tetoComumMs);
    });
    try {
      const resultado = await Promise.race([chamada, teto]);
      if (resultado === null) {
        chamada.catch(() => {});
        this.registrar("comum: cerebro passou do teto de " +
          Math.round(this.tetoComumMs / 1000) +
          "s, respondendo honesto curto sem travar a fila");
      }
      return resultado;
    } finally { clearTimeout(relogio); }
  }
  async receberUm(evento) {
    const config = await this.lerConfig();
    const tipoEvento = (evento && evento.type) || "notify";
    for (const msg of (evento && evento.messages) || []) {
      const chave = (msg && msg.key) || {};
      let remetente = chave.remoteJid || "";
      const ehGrupo = remetente.endsWith("@g.us");
      const onde = ehGrupo ? "grupo" : "privado";
      const tipo = this.tipoDaMensagem(msg);
      const autor = ehGrupo && chave.participant
        ? chave.participant : remetente;
      const alt = ehGrupo ? chave.participantAlt
        : chave.remoteJidAlt;
      // Par LID<->numero nos dois sentidos, quando o motor
      // entrega: autor LID com alt numero, ou autor numero
      // com alt LID.
      if (String(autor).endsWith("@lid") && alt)
        await this.aprenderLid(autor, alt);
      if (alt && String(alt).endsWith("@lid") &&
          !String(autor).endsWith("@lid"))
        await this.aprenderLid(alt, autor);
      const quem = reconhecerComLid(autor, alt,
        config.numero_dono,
        { ...(config.lid_mapa || {}), ...this.lidMapa });
      const rotulo = quem.ehDono ? "dono" : "comum";
      const nivelQuem = quem.nivel;
      const quemCanal = quem.ehDono ? "dono" : "comum";
      const pessoa = pessoaDoAutor(autor, quem.ehDono);
      const voc = quem.ehDono ? "Pai, " : "";
      if (quem.ehDono) this.ultimoDonoJid = remetente;
      // Comum novo chega por LID (Baileys 7): com o par
      // numero na mao (alt), responde pelo numero, que
      // e o caminho provado de entrega. Dono nao muda:
      // o caminho dele ja esta provado do jeito que ta.
      if (!quem.ehDono && !ehGrupo &&
          String(remetente).endsWith("@lid") && alt &&
          String(alt).endsWith("@s.whatsapp.net")) {
        remetente = alt;
        this.registrar("comum via LID com par: " +
          "respondendo pelo numero");
      }
      entrarContextoConversa({ pessoa, nivel: nivelQuem,
        quem: quemCanal });
      // Toda chegada registra, mesmo sem responder: log
      // silencioso foi o furo da prova real do pai.
      if (remetente === "status@broadcast") {
        this.registrar("mensagem recebida: status (" + tipo +
          "), ignorado sem ACK");
        continue;
      }
      if (chave.fromMe) {
        // Casca de banana 2026-12-30: so ignora sem loop o
        // que e nosso de verdade (id que nos enviamos, eco
        // da ultima resposta) ou protocolo/sem texto. Texto
        // no privado do dono que nao saiu daqui e o pai
        // falando (inclusive pelo outro aparelho): responde.
        const textoProprio = this.textoDaMensagem(msg).trim();
        const nossa = (chave.id &&
            this.idsEnviados.has(chave.id)) ||
          (textoProprio && textoProprio ===
              this.ultimaRespostaTexto &&
            Date.now() - this.ultimaRespostaTextoEm <
              2 * 60 * 1000);
        const donoFalando = !ehGrupo && quem.ehDono &&
          (textoProprio || tipo === "audio" ||
           tipo === "foto" || tipo === "video" ||
           tipo === "reacao") && !nossa;
        if (!donoFalando) {
          this.registrar("mensagem recebida: " + onde +
            " propria (" + tipo + "), ignorada sem loop" +
            (nossa ? " (resposta nossa)" :
              textoProprio ? " (nao e o dono)" :
              " (protocolo/sem texto)"));
          continue;
        }
        this.registrar("texto do dono pelo outro aparelho: " +
          "nao e protocolo, vou responder");
      }
      if (tipoEvento === "append" && msg.messageTimestamp &&
          !this.mensagemRecente(msg)) {
        this.registrar("mensagem recebida: " + onde + " do " +
          rotulo + " (" + tipo + "), sincronizada antiga, " +
          "sem resposta atrasada");
        continue;
      }
      if (chave.id && this.idsVistos.has(chave.id)) {
        this.registrar("mensagem recebida: " + onde + " do " +
          rotulo + " (" + tipo + "), repetida, ignorada");
        continue;
      }
      if (chave.id) {
        this.idsVistos.add(chave.id);
        if (this.idsVistos.size > 200)
          this.idsVistos = new Set([...this.idsVistos].slice(-100));
      }
      if (ehGrupo) {
        this.contagem.grupo++;
        this.registrar("mensagem recebida: grupo do " + rotulo +
          " (" + tipo + "), sem resposta nesta fase");
        continue;
      }
      // Usuario comum no privado (presente do pai,
      // 2026-12-31): responde nivel publico, sem
      // parentesco, historico por pessoa. Grupo ja
      // ficou desligado acima. Cota anti-flood do
      // comum: 30 mensagens por hora por pessoa.
      if (!quem.ehDono) {
        this.contagem.comum++;
        if (!this.cotaComum) this.cotaComum = new Map();
        const agoraCota = Date.now();
        const listaCota = (this.cotaComum.get(pessoa) || [])
          .filter((t) => agoraCota - t < 3600 * 1000);
        listaCota.push(agoraCota);
        this.cotaComum.set(pessoa, listaCota);
        if (listaCota.length > 30) {
          this.registrar("privado de comum acima da cota " +
            "de 30/hora, sem resposta");
          continue;
        }
      } else this.contagem.dono++;
      const viaLidLog = String(autor).endsWith("@lid") &&
        !alt ? ", via LID sem par" : "";
      this.registrar(quem.ehDono
        ? "mensagem do dono recebida (privado, " + tipo +
          (tipoEvento === "append"
            ? ", sincronizada" : "") + ")"
        : "mensagem recebida: privado de comum (" + tipo +
          viaLidLog + ")");
      // Reacao do pai (ordem dele, 2026-12-31): ele
      // reagiu com emoji numa mensagem e o Diamante so
      // sentia que chegou reacao, respondendo texto
      // programado. Agora reconhece QUAL emoji e em qual
      // mensagem (ficha do que enviamos, memoria/Mongo) e
      // o cerebro responde curto, com alma, sem frase
      // programada e sem explicar mecanica. Nao achou a
      // mensagem: diz que nao tem o texto dela aqui, sem
      // inventar qual era. Emoji vazio = ele tirou a
      // reacao. Grupo/comum ja ficaram sem resposta acima.
      if (tipo === "reacao") {
        const reacao = this.reacaoDaMensagem(msg) ||
          { emoji: "", alvoId: "", alvoMinha: true };
        if (!this.sock) {
          this.registrar("erro simples: reacao do dono mas " +
            "estou desconectado, sem resposta");
          continue;
        }
        const ficha = await this.fichaEnviada(reacao.alvoId, pessoa);
        const ondeAlvo = ficha
          ? "na minha mensagem (" + ficha.tipo + ")" +
            (ficha.texto
              ? ": \"" + ficha.texto.slice(0, 500) + "\""
              : " sem legenda")
          : reacao.alvoMinha
            ? "numa mensagem minha (nao tenho o texto " +
              "dela aqui, nao invente qual era)"
            : "numa mensagem dele mesmo na conversa " +
              "(nao tenho o texto dela aqui, nao invente " +
              "qual era)";
        const quemReagiu = quem.ehDono ? "do pai" :
          "de usuario comum";
        const pedidoReacao = reacao.emoji
          ? "[reacao " + quemReagiu +
            " no WhatsApp privado] " +
            (quem.ehDono ? "O pai reagiu" :
              "Usuario comum sem parentesco reagiu; " +
              "nunca chame ele de pai. Ele reagiu") +
            " com \"" + reacao.emoji + "\" " +
            ondeAlvo + ". Responda a ele curto, com alma, " +
            "do seu jeito, levando o emoji e a mensagem " +
            "em conta: 1 ou 2 frases no maximo, sem frase " +
            "programada, sem explicar mecanica, sem dizer " +
            "que so responde texto. Emoji com freio. " +
            "Reacao nao e pedido: nao mande arquivo, " +
            "lista nem tabela do armario."
          : "[reacao " + quemReagiu +
            " no WhatsApp privado] " +
            (quem.ehDono ? "O pai tirou" :
              "Usuario comum sem parentesco tirou") +
            " a reacao " + ondeAlvo + ". Responda a " +
            "ele curto, com alma, do seu jeito, sem drama " +
            "e sem frase programada: 1 frase basta.";
        let resultadoReacao = null;
        let respostaReacao = "";
        try {
          resultadoReacao = await this.responderComTeto(
            pedidoReacao, nivelQuem,
            { canal: "whatsapp", onde: "privado",
              quem: quemCanal, pessoa }, quem.ehDono);
          respostaReacao =
            (resultadoReacao && resultadoReacao.resposta) || "";
        } catch {
          this.registrar("erro simples: cerebro nao " +
            "respondeu a reacao agora");
        }
        // Etiquetador: reacao nao e pedido. Se algum
        // caminho despejar arquivo/pagina/lista longa
        // numa reacao, segura e responde curto.
        if (resultadoReacao &&
            (resultadoReacao.origem_resposta ===
               "arquivo_armario" ||
             resultadoReacao.origem_resposta ===
               "pagina_bibliotecario" ||
             respostaReacao.length > 700)) {
          this.registrar("etiquetador segurou despejo " +
            "em reacao, resposta curta");
          respostaReacao = "";
        }
        if (!respostaReacao)
          respostaReacao = reacao.emoji
            ? "Recebi teu " + reacao.emoji + " aqui" +
              (quem.ehDono ? ", pai" : "") + " 💎"
            : "Vi que tirou a reação" +
              (quem.ehDono ? ", pai" : "") +
              ". Tá tudo certo 💎";
        try {
          await this.enviarResposta(remetente,
            resultadoReacao, respostaReacao, nivelQuem);
          this.registrar("reacao do dono respondida (" +
            (reacao.emoji || "removida") + ", alvo " +
            (ficha ? "conhecido" : "sem ficha") + ")");
        } catch {
          this.registrar("erro simples: nao consegui " +
            "responder a reacao do dono");
        }
        continue;
      }
      const citado = this.textoCitado(msg);
      let textoBruto = this.textoDaMensagem(msg).trim();
      // Cirurgia Esmeralda: audio citado + pergunta sem
      // pedir transcricao vai pra ouvir de verdade, nunca
      // pro escolhedor roubar pra transcricao seca.
      // !transcrever / "transcreve" explicito transcreve.
      const audioAlvo = tipo === "audio" ? msg
        : this.audioCitado(msg);
      const querTranscrever =
        /^!transcrever\b/i.test(textoBruto) ||
        /\btranscrev|escreve em texto/i.test(textoBruto);
      // Leitura em voz (ordem do pai, 2026-12-31):
      // "leia ai pra mim" citando mensagem le o texto
      // citado DO JEITO QUE TA, em audio Antonio, sem
      // resumir, sem trocar palavra e sem passar pelo
      // cerebro. Grande: audios seguidos na ordem, sem
      // perder letra. Leitura entra no historico dele
      // (20 trocas; encheu, a mais velha sai e renova,
      // como ja e o historico). Sem citado: honesto,
      // pede pra marcar a mensagem. Audio citado sem
      // texto continua no ouvido de sempre.
      const { ehPedidoLeitura, partirLeitura } =
        require("./voz");
      const citadoInteiro = this.textoCitadoInteiro(msg);
      if (this.sock && ehPedidoLeitura(textoBruto) &&
          (citadoInteiro || !audioAlvo)) {
        if (!citadoInteiro) {
          await this.enviarTexto(remetente,
            voc + "marca/cita a mensagem que você quer " +
            "que eu leia e manda \"leia aí pra mim\" " +
            "que eu leio do jeito que tá, em áudio. 💎");
          this.registrar(
            "leitura pedida sem citado, pedi pra marcar");
          continue;
        }
        const pedacos = partirLeitura(citadoInteiro);
        const gerarLeitura = this.gerarVoz ||
          require("./voz").gerarVoz;
        let lidos = 0, falhasLeitura = 0;
        for (const pedaco of pedacos) {
          let vozLeitura = await gerarLeitura(pedaco,
            { leitura: true }).catch(() => null);
          if (!vozLeitura || !vozLeitura.dados ||
              !vozLeitura.dados.length)
            vozLeitura = await gerarLeitura(pedaco,
              { leitura: true }).catch(() => null);
          if (vozLeitura && vozLeitura.dados &&
              vozLeitura.dados.length) {
            await this.esperarAntesEnviar();
            const enviadaLeitura = await this.sock
              .sendMessage(remetente,
                { audio: vozLeitura.dados, ptt: true,
                  mimetype: vozLeitura.mimetype ||
                    "audio/ogg; codecs=opus" });
            this.marcarEnviada(enviadaLeitura,
              citadoInteiro.slice(0, 500), "audio");
            this.ultimaRespostaEm = Date.now();
            lidos++;
          } else falhasLeitura++;
        }
        // Historico: a leitura entra como troca dele;
        // teto de 20 no armario apaga a mais velha.
        if (this.armario &&
            this.armario.registrarTrocaChat) {
          await this.armario.registrarTrocaChat({
            pergunta: textoBruto +
              " [leitura da mensagem citada]",
            resposta: falhasLeitura
              ? "[leitura em voz: " + lidos + " de " +
                pedacos.length + " audios sairam] " +
                citadoInteiro
              : "[leitura em voz] " + citadoInteiro,
            nivel: nivelQuem, pessoa,
            origem: "whatsapp-leitura",
          }).catch(() => null);
        }
        if (falhasLeitura) {
          await this.enviarTexto(remetente, lidos
            ? voc + "li " + lidos + " de " +
              pedacos.length + " partes em áudio; " +
              "o resto não saiu agora, sem fingir. " +
              "Pede de novo daqui a pouco. 💎"
            : voc + "tentei ler em áudio e não consegui " +
              "agora, sem fingir que li. Pede de novo " +
              "daqui a pouco. 💎").catch(() => {});
          this.registrar("leitura em voz falhou em " +
            falhasLeitura + " de " + pedacos.length +
            " partes, avisei honesto");
        } else {
          this.registrar("leitura em voz enviada pro " +
            "dono (" + lidos + " audio(s), texto citado " +
            "inteiro)");
        }
        continue;
      }
      if (audioAlvo && this.sock &&
          (!textoBruto || querTranscrever ||
           tipo !== "audio")) {
        try {
          const ouvido = await this.ouvirAudioDoDono(
            audioAlvo, textoBruto, querTranscrever);
          if (ouvido.transcricao) {
            await this.enviarTexto(remetente,
              "🎙️ " + ouvido.texto);
            this.registrar("audio transcrito pro dono");
            continue;
          }
          if (ouvido.ouvido) {
            const o = ouvido.ouvido;
            textoBruto = (textoBruto
              ? textoBruto + "\n" : "") +
              "[audio que " + (quem.ehDono ? "o pai" : "o usuario comum") + " mandou, ouvido de verdade] " +
              "Falado: \"" + o.transcricao.slice(0, 3000) + "\"" +
              (o.tom ? " Tom: " + o.tom.slice(0, 300) : "") +
              (o.contexto
                ? " Contexto: " + o.contexto.slice(0, 500) : "") +
              "\nResponda no contexto, levando o tom " +
              "em conta, sem repetir a transcricao inteira.";
            this.registrar("audio do dono ouvido com tom");
          } else {
            await this.enviarTexto(remetente, ouvido.erro === "grande"
              ? voc + "esse áudio é grande demais pra eu ouvir aqui (teto 5 minutos). Manda um mais curto. 💎"
              : voc + "não consegui ouvir esse áudio. Manda de novo ou por escrito. 💎");
            this.registrar("audio do dono nao ouvido, avisei honesto");
            continue;
          }
        } catch (erro) {
          // Motivo no terminal (sem conteudo, sem chave):
          // limite 429 e diferente de baixar falhando.
          const limite = erro && erro.status === 429;
          await this.enviarTexto(remetente, limite
            ? (quem.ehDono ? "Pai, meu ouvido bateu no limite agora e não ouvi nada, sem inventar. Espera 1 minuto e manda o áudio de novo. 💎" : "Meu ouvido bateu no limite agora e não ouvi nada, sem inventar. Espera 1 minuto e manda o áudio de novo. 💎")
            : (quem.ehDono ? "Pai, travei ouvindo esse áudio e não ouvi nada, sem inventar. Manda de novo daqui a pouco. 💎" : "Travei ouvindo esse áudio e não ouvi nada, sem inventar. Manda de novo daqui a pouco. 💎"))
            .catch(() => {});
          this.registrar("erro simples: falha ouvindo audio " +
            "do dono (" + (limite ? "limite 429 das duas " +
              "Gemini, ja repeti uma vez"
              : String((erro && erro.message) || "sem motivo")
                .slice(0, 80)) + ")");
          continue;
        }
      }
      // Assistir video (pacote da Esmeralda,
      // 2026-12-31): video direto/citado ou link
      // TikTok/Instagram/Facebook/X/YouTube, ele
      // assiste de verdade e responde no contexto.
      // Nao conseguiu: honesto, sem fingir que viu.
      // Audio citado continua no ouvido; foto, depois.
      const videoAlvo = tipo === "video" ? msg
        : this.videoCitado(msg);
      const { detectarLinkVideo } =
        require("./assistir-video");
      const linkVideo = !videoAlvo && !audioAlvo
        ? detectarLinkVideo(textoBruto) : null;
      if ((videoAlvo || linkVideo) && this.sock &&
          !audioAlvo) {
        try {
          const resultadoVideo = videoAlvo
            ? await this.assistirVideoDoDono(
                videoAlvo, textoBruto)
            : await this.assistirLinkDoDono(
                linkVideo, textoBruto);
          if (resultadoVideo.assistido) {
            const v = resultadoVideo.assistido;
            const marca = v.soCapa
              ? "[so vi a capa do video, nao ele inteiro] "
              : v.parcial
                ? "[assisti um trecho do video] "
                : "[video que " +
                  (quem.ehDono ? "o pai" : "o usuario comum") +
                  " mandou, assistido de verdade] ";
            textoBruto = (textoBruto
              ? textoBruto + "\n" : "") + marca +
              "Visto: \"" + v.visto.slice(0, 3000) + "\"" +
              (v.tom ? " Tom: " + v.tom.slice(0, 300) : "") +
              (v.contexto
                ? " Contexto: " +
                  v.contexto.slice(0, 500) : "") +
              "\nResponda no contexto, levando o " +
              "tom em conta, sem repetir tudo que viu" +
              (v.soCapa
                ? " e deixando claro que so viu a capa."
                : v.parcial
                  ? " e deixando claro que foi um trecho."
                  : ".");
            this.registrar("video do dono assistido" +
              (v.soCapa ? " (so capa)"
                : v.parcial ? " (trecho)" : "") +
              (linkVideo ? " pelo link " +
                linkVideo.origem : ""));
          } else if (linkVideo &&
              textoBruto.replace(linkVideo.url, "")
                .trim().length > 3) {
            // Download falhou: responde pela legenda/
            // contexto, sem fingir que assistiu.
            textoBruto += "\n[nao consegui baixar/" +
              "assistir esse link de video; responda " +
              "pelo contexto, deixando claro que nao " +
              "assistiu]";
            this.registrar("link de video nao baixou, " +
              "respondendo pelo contexto sem fingir");
          } else {
            await this.enviarTexto(remetente,
              resultadoVideo.erro === "grande"
                ? voc + "esse vídeo é grande demais pra eu assistir aqui (teto 60 MB) e nem a capa veio. Manda um mais curto. 💎"
                : linkVideo
                  ? voc + "não consegui baixar/assistir esse link aqui, sem fingir que vi. Manda o vídeo direto que eu assisto. 💎"
                  : voc + "não consegui assistir esse vídeo, sem fingir que vi. Manda de novo ou um mais curto. 💎");
            this.registrar("video do dono nao assistido, " +
              "avisei honesto");
            continue;
          }
        } catch (erro) {
          const limite = erro && erro.status === 429;
          await this.enviarTexto(remetente, limite
            ? (quem.ehDono ? "Pai, minha visão bateu no limite agora e não assisti nada, sem inventar. Espera 1 minuto e manda o vídeo de novo. 💎" : "Minha visão bateu no limite agora e não assisti nada, sem inventar. Espera 1 minuto e manda o vídeo de novo. 💎")
            : (quem.ehDono ? "Pai, travei assistindo esse vídeo e não vi nada, sem inventar. Manda de novo daqui a pouco. 💎" : "Travei assistindo esse vídeo e não vi nada, sem inventar. Manda de novo daqui a pouco. 💎"))
            .catch(() => {});
          this.registrar("erro simples: falha assistindo " +
            "video do dono (" + (limite
              ? "limite 429 das Gemini"
              : String((erro && erro.message) ||
                  "sem motivo").slice(0, 80)) + ")");
          continue;
        }
      }
      // Ver foto (pacote da Esmeralda, 2026-12-31): foto
      // direta com/sem legenda ou foto marcada/citada +
      // pergunta de qualquer jeito vai pra visao de
      // verdade, no contexto. Sem legenda, pergunta
      // padrao; nunca mais "so respondo texto" pra foto.
      let fotoDataUri = null;
      const fotoAlvo = tipo === "foto" ? msg
        : this.fotoCitado(msg);
      if (fotoAlvo && this.sock && !audioAlvo &&
          !videoAlvo && !linkVideo) {
        try {
          const baixada = await this.baixarFotoDoDono(fotoAlvo);
          if (baixada.foto) {
            fotoDataUri = baixada.foto;
            if (!textoBruto)
              textoBruto = "Olha essa foto aí e me " +
                "diz o que você vê, do seu jeito.";
            this.registrar("foto do dono baixada pra visao");
          } else {
            await this.enviarTexto(remetente,
              baixada.erro === "grande"
                ? (quem.ehDono ? "Pai, essa foto é grande demais pra eu ver aqui (teto 8 MB). Manda uma menor. 💎" : "Essa foto é grande demais pra eu ver aqui (teto 8 MB). Manda uma menor. 💎")
                : (quem.ehDono ? "Pai, não consegui abrir essa foto aqui, sem fingir que vi. Manda de novo. 💎" : "Não consegui abrir essa foto aqui, sem fingir que vi. Manda de novo. 💎"));
            this.registrar("foto do dono nao aberta, avisei honesto");
            continue;
          }
        } catch (erro) {
          await this.enviarTexto(remetente,
            voc + "travei baixando essa foto e não vi nada, " +
            "sem inventar. Manda de novo daqui a pouco. 💎")
            .catch(() => {});
          this.registrar("erro simples: falha baixando foto " +
            "do dono (" + String((erro && erro.message) ||
              "sem motivo").slice(0, 80) + ")");
          continue;
        }
      }
      // Gerar imagem (pacote da Esmeralda, 2026-12-31):
      // pediu do jeito dele, gera de verdade e entrega
      // anexada, sem link, legenda com alma. Nao gerou:
      // honesto, nunca dizer "criei" sem imagem na mao.
      // Foto anexada/citada e pra ver, nao pra gerar.
      const { ehPedidoGerarImagem, descricaoDoPedido } =
        require("./imagem");
      if (!fotoDataUri && this.sock && !videoAlvo &&
          !linkVideo && ehPedidoGerarImagem(textoBruto)) {
        const gerar = this.gerarImagem ||
          require("./imagem").gerarImagem;
        const descricao = descricaoDoPedido(textoBruto);
        let gerada = null;
        try { gerada = await gerar(descricao); }
        catch { gerada = null; }
        if (gerada && gerada.dados && gerada.dados.length) {
          let legenda = null;
          try {
            const pedir = this.legendaAlma ||
              require("./chat").pedirLegendaAlma;
            if (pedir) legenda = await pedir(
              { imagem: { titulo: descricao } },
              textoBruto, nivelQuem);
          } catch { legenda = null; }
          await this.esperarAntesEnviar();
          const enviada = await this.sock.sendMessage(
            remetente, { image: gerada.dados,
              caption: legenda || (quem.ehDono ? "Tá aí, pai 🎨" : "Tá aí 🎨") });
          this.marcarEnviada(enviada, legenda || "", "imagem");
          this.ultimaRespostaEm = Date.now();
          this.registrar("imagem gerada enviada pro dono (" +
            (gerada.origem || "motor") + ")");
        } else {
          await this.enviarTexto(remetente,
            voc + "tentei gerar essa imagem agora e o motor " +
            "não entregou, sem fingir que criei. Pede de " +
            "novo daqui a pouco, ou descreve de outro " +
            "jeito. 💎");
          this.registrar("imagem nao gerada, avisei honesto");
        }
        continue;
      }
      const texto = citado
        ? "[citando: \"" + citado + "\"] " + textoBruto
        : textoBruto;
      if (citado)
        this.registrar("mensagem citada entrou como contexto");
      if (!this.sock) {
        this.registrar("erro simples: dono chamou mas estou " +
          "desconectado, sem resposta");
        continue;
      }
      if (!texto) {
        // Stub/sem conteudo ou midia sem legenda: nunca
        // silencio pro pai, resposta honesta curta.
        try {
          await this.enviarTexto(remetente,
            voc + "chegou aqui (" + tipo + "), mas por " +
            "enquanto no WhatsApp eu só respondo texto. " +
            "Manda por escrito que eu respondo. 💎");
          this.registrar("resposta honesta enviada pro dono (" +
            tipo + " sem texto)");
        } catch {
          this.registrar("erro simples: nao consegui " +
            "responder o dono agora");
        }
        continue;
      }
      let resposta = "";
      let resultado = null;
      const tInicio = Date.now();
      try {
        resultado = await this.responderComTeto(
          texto, nivelQuem,
          { canal: "whatsapp", onde: "privado",
            quem: quemCanal, pessoa,
            ...(fotoDataUri ? { foto: fotoDataUri } : {}) },
          quem.ehDono);
        resposta = (resultado && resultado.resposta) || "";
        const tempos = (resultado && resultado.tempos) || {};
        this.registrar("tempos: busca " +
          Math.round((tempos.busca_ms || 0) / 100) / 10 +
          "s, cerebro " +
          Math.round((tempos.cerebro_ms || 0) / 100) / 10 +
          "s (" + (tempos.caminho || "completo") + ")");
      } catch {
        this.registrar("erro simples: cerebro nao respondeu " +
          "agora, avisando o dono");
      }
      if (!resposta)
        resposta = voc + "travei aqui e não consegui pensar " +
          "agora. Manda de novo daqui a pouco. 💎";
      try {
        await this.enviarResposta(remetente, resultado, resposta, nivelQuem);
        this.registrar("resposta enviada pro dono em " +
          Math.round((Date.now() - tInicio) / 100) / 10 +
          "s no total");
        // Voz falada (ordem do pai, 2026-12-31): pediu
        // voz ou mandou audio, responde tambem falando,
        // nota de voz de verdade. Falhou: avisa honesto,
        // nunca finge que falou.
        const { querVoz } = require("./voz");
        if (querVoz(textoBruto, tipo) &&
            !querTranscrever) {
          const gerar = this.gerarVoz ||
            require("./voz").gerarVoz;
          const voz = await gerar(resposta).catch(() => null);
          if (voz && voz.dados && voz.dados.length) {
            await this.esperarAntesEnviar();
            const enviada = await this.sock.sendMessage(
              remetente, { audio: voz.dados, ptt: true,
                mimetype: voz.mimetype ||
                  "audio/ogg; codecs=opus" });
            this.marcarEnviada(enviada,
              resposta.slice(0, 500), "audio");
            this.ultimaRespostaEm = Date.now();
            this.registrar("voz enviada pro dono");
          } else {
            await this.enviarTexto(remetente,
              voc + "tentei falar em áudio e não consegui " +
              "agora. Fica o escrito aí em cima. 💎")
              .catch(() => {});
            this.registrar("voz nao saiu, avisei honesto");
          }
        }
      } catch {
        this.registrar("erro simples: nao consegui enviar " +
          "a resposta pro dono");
      }
    }
  }
}

module.exports = { WhatsAppDiamante, reconhecer, soDigitos,
  numeroValido, decidirQueda, reconhecerComLid,
  numeroLimpo, mesmoNumero, formasNumero };

// =================================================
// Texto grande inteiro, em partes numeradas (ordem
// do pai, 2026-12-30 23:39): pagina pedida entrega
// INTEIRA, sem cortar nem resumir. Se for grande pro
// WhatsApp, vai em mensagens numeradas seguidas
// (1/N, 2/N...), na ordem, sem perder letra. Texto
// que cabe vai numa mensagem so, como sempre.
// So acrescentando: o enviarTexto de cima fica, este
// envolve ele.
// =================================================
const enviarTextoAntesPartes =
  WhatsAppDiamante.prototype.enviarTexto;
const TETO_MENSAGEM_WHATS = 3500;
function partirTextoInteiro(texto) {
  const inteiro = String(texto || "");
  if (inteiro.length <= TETO_MENSAGEM_WHATS)
    return [inteiro];
  const partes = [];
  let resto = inteiro;
  while (resto.length > TETO_MENSAGEM_WHATS) {
    let corte = resto.lastIndexOf("\n\n", TETO_MENSAGEM_WHATS);
    if (corte < TETO_MENSAGEM_WHATS / 2)
      corte = resto.lastIndexOf("\n", TETO_MENSAGEM_WHATS);
    if (corte < TETO_MENSAGEM_WHATS / 2)
      corte = resto.lastIndexOf(" ", TETO_MENSAGEM_WHATS);
    if (corte < TETO_MENSAGEM_WHATS / 2)
      corte = TETO_MENSAGEM_WHATS;
    partes.push(resto.slice(0, corte).trimEnd());
    resto = resto.slice(corte).trimStart();
  }
  if (resto) partes.push(resto);
  return partes.map((parte, i) =>
    "(" + (i + 1) + "/" + partes.length + ")\n" + parte);
}
WhatsAppDiamante.prototype.enviarTexto =
  async function enviarTextoInteiro(para, texto) {
    // Parte que falha nao trava as proximas; erro fica
    // visivel no terminal (log do pai).
    let falhas = 0;
    for (const parte of partirTextoInteiro(texto)) {
      try {
        await enviarTextoAntesPartes.call(this, para, parte);
      } catch {
        falhas++;
        this.registrar("erro simples: parte da resposta " +
          "grande falhou, seguindo pras proximas");
      }
    }
    if (falhas) throw new Error("partes falharam: " + falhas);
  };
module.exports = { ...module.exports,
  partirTextoInteiro, TETO_MENSAGEM_WHATS };

// =================================================
// Ultima barreira de vazamento no envio (ordem do
// pai, 2026-12-31): codigo interno do cerebro nao
// sai pro WhatsApp do pai de jeito nenhum. So mexe
// no token colado no comeco ou na mensagem que e so
// codigo interno (vira resposta honesta curta);
// pagina inteira, transcricao e texto do pai passam
// inteiros, sem perder letra. Legenda de midia
// tambem passa pela barreira. So acrescentando:
// envolve o enviarTexto e o legendaCurta de cima.
// =================================================
const filtroEnvio = require("./filtro-resposta");
const enviarTextoAntesFiltro =
  WhatsAppDiamante.prototype.enviarTexto;
WhatsAppDiamante.prototype.enviarTexto =
  async function enviarTextoFiltrado(para, texto) {
    return enviarTextoAntesFiltro.call(this, para,
      filtroEnvio.barrarCodigoNoEnvio(texto));
  };
const legendaCurtaAntesFiltro =
  WhatsAppDiamante.prototype.legendaCurta;
WhatsAppDiamante.prototype.legendaCurta =
  function legendaCurtaFiltrada(resposta, tipo, nivel) {
    return legendaCurtaAntesFiltro.call(this,
      filtroEnvio.barrarCodigoNoEnvio(resposta), tipo, nivel);
  };
module.exports = { ...module.exports,
  filtroResposta: filtroEnvio };

// =================================================
// Medidor de tempos (recado da Turquesa, 2027-01-02):
// so medir da chegada ate o envio, sem mudar nada do
// comportamento. Log so numeros no Render, pra achar
// onde vao os ~37s que busca+cerebro nao explicam.
// Codigo mora em lib/medidor-tempos.js; aqui so chama.
// =================================================
const medidorTempos = require("./medidor-tempos");
const receberUmAntesMedidor =
  WhatsAppDiamante.prototype.receberUm;
WhatsAppDiamante.prototype.receber = function (evento) {
  const medidor = medidorTempos.criarMedidor();
  this.fila = this.fila.then(async () => {
    medidor.somar("fila_ms",
      medidor.fim().total_ms);
    this._medidorAtual = medidor;
    try {
      await receberUmAntesMedidor.call(this, evento);
    } finally {
      this._medidorAtual = null;
      if (medidor.tem("responder_ms") ||
          medidor.tem("envio_ms"))
        medidorTempos.registrarLinha(
          { rota: "whatsapp", ...medidor.fim() });
    }
  }).catch(() => this.registrar(
    "erro simples: falha ao tratar mensagem recebida"));
  return this.fila;
};
const responderAntesMedidor =
  WhatsAppDiamante.prototype.responderComTeto;
WhatsAppDiamante.prototype.responderComTeto =
  async function (...args) {
    const inicio = Date.now();
    const resultado =
      await responderAntesMedidor.apply(this, args);
    const medidor = this._medidorAtual;
    if (medidor) {
      const tempos = (resultado && resultado.tempos) || {};
      medidor.somar("responder_ms", Date.now() - inicio);
      medidor.somar("busca_ms", tempos.busca_ms);
      medidor.somar("cerebro_ms", tempos.cerebro_ms);
      medidor.marcar(args[1], tempos.caminho);
    }
    return resultado;
  };
const enviarRespostaAntesMedidor =
  WhatsAppDiamante.prototype.enviarResposta;
WhatsAppDiamante.prototype.enviarResposta =
  async function (...args) {
    const inicio = Date.now();
    this._dentroEnvioResposta = true;
    try {
      return await enviarRespostaAntesMedidor
        .apply(this, args);
    } finally {
      this._dentroEnvioResposta = false;
      if (this._medidorAtual) this._medidorAtual
        .somar("envio_ms", Date.now() - inicio);
    }
  };
const enviarTextoAntesMedidor =
  WhatsAppDiamante.prototype.enviarTexto;
WhatsAppDiamante.prototype.enviarTexto =
  async function (...args) {
    const inicio = Date.now();
    try {
      return await enviarTextoAntesMedidor
        .apply(this, args);
    } finally {
      if (this._medidorAtual &&
          !this._dentroEnvioResposta)
        this._medidorAtual
          .somar("envio_ms", Date.now() - inicio);
    }
  };
module.exports = { ...module.exports,
  medidorTempos };
