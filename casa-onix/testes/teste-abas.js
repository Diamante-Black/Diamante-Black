// Prova das abas (2026-12-30, ordem do pai): barra neon,
// abre no Chat, trocar mostra so a gaveta certa, marcador
// sempre visivel, nenhuma funcao/id/porta sumiu.
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste-abas";
delete process.env.MONGODB_URI;
const { servidor } = require("../server");
let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}
servidor.listen(0, async () => {
  const base = "http://127.0.0.1:" + servidor.address().port;
  const tela = await fetch(base + "/").then((r) => r.text());
  for (const aba of ["chat", "alimentar", "arquivo", "buscar",
      "memoria", "historico", "whatsapp", "chave"])
    confere("aba " + aba + " na barra",
      tela.includes('data-aba="' + aba + '"') &&
      tela.includes("trocarAba('" + aba + "')"));
  confere("barra neon e aba ativa marcada",
    tela.includes("#abas button.ativa") &&
    tela.includes("classList.toggle('ativa'"));
  confere("abre no Chat depois de entrar",
    tela.includes("trocarAba('chat')"));
  confere("marcador de memoria sempre visivel",
    tela.includes('data-abas="sempre memoria"') &&
    tela.includes('id="memoria-texto"'));
  confere("resultado volta pra aba da ferramenta",
    tela.includes('data-abas="alimentar buscar arquivo memoria"'));
  confere("trocar mostra so a gaveta certa",
    tela.includes("abas.includes('sempre')||abas.includes(nome)"));
  for (const id of ["chave", "titulo", "texto", "pergunta",
      "arquivo", "chat-pergunta", "chat-foto", "whats-numero-bot",
      "whats-numero-dono", "whats-qr", "whats-logs",
      "whats-pairing", "saida"])
    confere("id intacto: " + id, tela.includes('id="' + id + '"'));
  for (const fn of ["alimentar()", "buscar()", "enviarArquivo()",
      "enviarChat()", "limparHistorico()", "gerarQrWhats()",
      "gerarPairingWhats()", "limparLogsWhats()",
      "desparearWhats()", "salvarChave()", "sair()"])
    confere("funcao intacta: " + fn, tela.includes(fn));
  confere("10 grupos continuam os mesmos",
    (tela.match(/class="grupo"/g) || []).length === 10);
  console.log("\n" + passou + "/" + total);
  servidor.close();
  process.exit(passou === total ? 0 : 1);
});
