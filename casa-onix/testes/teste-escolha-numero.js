// Prova escolha por numero (print do pai,
// 2026-12-31 13:54): pediu a tabela, achou 2
// arquivos, perguntou qual, o pai respondeu "2" e
// o Diamante Black fingiu que nao tinha acesso ao
// Guia de Emojis e Significados.pdf do armario.
// Agora numero sozinho entrega o escolhido montado
// na mesma resposta, mesmo se a casa reiniciou
// (lista recuperada do historico), e negacao de
// acesso a arquivo do armario nao chega no pai.
process.env.CASA_TURQUESA_URL = "https://casa-teste.exemplo";
process.env.DIAMANTE_BLACK_KEY = "chave-teste-casa";
process.env.CASA_CHAT_RETRY_MS = "5";
delete process.env.GEMINI_API_KEY;
delete process.env.GEMINI_API_KEY_1;
delete process.env.GEMINI_API_KEY_2;
delete process.env.MONGODB_URI;
let passou = 0, total = 0;
const confere = (n, c) => { total++; if (c) passou++;
  console.log(c ? "OK  " : "FALHOU", n); };
const rag = require("../lib/rag");
const chat = require("../lib/chat");
const { Armario } = require("../lib/armario");

const NEGACAO =
  "Pai, não tenho acesso ao Guia de Emojis e " +
  "Significados.pdf, então não consigo abrir " +
  "esse arquivo pra você.";

confere("numero sozinho reconhecido",
  rag.numeroEscolha("2") === 2 &&
  rag.numeroEscolha("quero o 2") === 2 &&
  rag.numeroEscolha("o segundo") === 2);
confere("conversa comum nao e escolha",
  rag.numeroEscolha("bom dia pai") === null &&
  rag.numeroEscolha("pagina 5 do livro") === null);
confere("negacao de acesso reconhecida",
  rag.ehNegacaoAcessoArmario(NEGACAO) &&
  !rag.ehNegacaoAcessoArmario(
    "Tamo junto, pai. Manda a braba. 🖤"));

async function armarioComDoisGuias() {
  const armario = new Armario();
  const doc1 = armario.novoDocumentoArquivo({
    titulo: "Guia Emojis",
    fonte: "guia-emojis.txt",
    nivel: "so_pai", etiquetas: ["emoji"],
    impressao_digital: "digital-guia-txt" });
  await armario.guardarPedacos(doc1, [
    "😂        Rindo muito\n❤️        Amor\n"]);
  await armario.registrarDocumento(doc1);
  const doc2 = armario.novoDocumentoArquivo({
    titulo: "Guia Emojis",
    fonte: "Guia_de_Emojis_e_Significados.pdf",
    nivel: "so_pai", etiquetas: ["emoji"],
    impressao_digital: "digital-guia-pdf" });
  await armario.guardarPedacos(doc2, [
    "💚        Coração verde\n" +
    "🥵        Calor suando\n" +
    "🖤        Diamante Black\n" +
    "😂        Rindo muito\n" +
    "❤️        Amor\n"]);
  await armario.registrarDocumento(doc2);
  return armario;
}

(async () => {
  // Cerebro negando acesso, se for chamado.
  global.fetch = async () => ({ ok: true, status: 200,
    json: async () => ({ resposta: NEGACAO }),
    text: async () => JSON.stringify(
      { resposta: NEGACAO }) });

  // Fluxo do print: pede, acha 2, pergunta qual.
  rag.limparEscolhasPendentes();
  const armario = await armarioComDoisGuias();
  const pedido = await chat.responderWhatsAppRapido(
    armario, "manda o arquivo guia emojis", "so_pai",
    { canal: "whatsapp", onde: "privado", quem: "dono" });
  confere("achou 2 e perguntou qual, numerado",
    /Achei mais de um/.test(pedido.resposta) &&
    /1\..*guia-emojis\.txt/.test(pedido.resposta) &&
    /2\..*Guia_de_Emojis_e_Significados\.pdf/
      .test(pedido.resposta));

  // Pai responde "2": entrega o PDF montado, sem
  // cerebro e sem fingir falta de acesso.
  const escolha = await chat.responderWhatsAppRapido(
    armario, "2", "so_pai",
    { canal: "whatsapp", onde: "privado", quem: "dono" });
  confere("numero 2 entrega o escolhido na mesma resposta",
    escolha.origem_resposta === "arquivo_armario" &&
    escolha.escolha_numero === 2 &&
    escolha.resposta.includes("Coração verde") &&
    escolha.resposta.includes("Diamante Black") &&
    !/não tenho acesso/i.test(escolha.resposta));
  confere("entregue montado pelo etiquetador",
    /1\. 💚 Coração verde/.test(escolha.resposta));

  // Casa reiniciou e perdeu a escolha pendente:
  // recupera a lista numerada do historico.
  rag.limparEscolhasPendentes();
  const armario2 = await armarioComDoisGuias();
  await chat.responderWhatsAppRapido(
    armario2, "manda o arquivo guia emojis", "so_pai",
    { canal: "whatsapp", onde: "privado", quem: "dono" });
  rag.limparEscolhasPendentes();
  const escolha2 = await chat.responderWhatsAppRapido(
    armario2, "2", "so_pai",
    { canal: "whatsapp", onde: "privado", quem: "dono" });
  confere("sem pendente, historico salva a escolha",
    escolha2.resposta.includes("Coração verde") &&
    !/não tenho acesso/i.test(escolha2.resposta));

  // Numero fora da lista: honesto com a lista de novo.
  const armario3 = await armarioComDoisGuias();
  await rag.entregarArquivo(
    armario3, "manda o arquivo guia emojis", "so_pai");
  const invalida = await rag.entregarArquivo(
    armario3, "9", "so_pai");
  confere("numero fora da lista nao inventa arquivo",
    invalida.origem_resposta === "escolha_invalida" &&
    /achei 2 arquivos/.test(invalida.resposta));

  // Cerebro negando acesso a arquivo que esta no
  // armario: negacao nao chega, entrega de verdade.
  rag.limparEscolhasPendentes();
  const armario4 = await armarioComDoisGuias();
  const negacao = await chat.responderWhatsAppRapido(
    armario4,
    "abre o Guia_de_Emojis_e_Significados.pdf pra mim",
    "so_pai",
    { canal: "whatsapp", onde: "privado", quem: "dono" });
  confere("negacao de acesso nao chega no pai",
    !/não tenho acesso/i.test(negacao.resposta) &&
    negacao.resposta.includes("Coração verde"));

  console.log(passou + "/" + total);
  if (passou !== total) process.exit(1);
})().catch((erro) => {
  console.error(erro);
  process.exit(1);
});
