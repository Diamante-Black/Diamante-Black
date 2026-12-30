// Prova da tela limpa (2026-12-30, pedido do pai): sem
// comentario enchendo o painel, cada ferramenta no seu
// grupo com borda neon, ids e funcoes intactos.
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste";
process.env.LIGACAO_TURQUESA_KEY = "chave-ligacao-de-teste";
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

  confere("chat so com o nome curto do pai",
    tela.includes("Chat — converse com Diamante Black") &&
    !tela.includes("Chat de teste"));
  confere("comentario de livros/exemplos saiu do chat",
    !tela.includes("Pergunta de gente") &&
    !tela.includes("quantos livros você tem? Quem é o Raskólnikov"));
  confere("enviar arquivo so com o comentario curto do pai",
    tela.includes("📂 PDF TXT ZIP código vídeos até 5 minutos, imagens só") &&
    !tela.includes("Limite honesto") && !tela.includes("512 MB"));
  confere("subtitulo longo e historico longo sairam",
    !tela.includes("Segundo armário do Diamante Black") &&
    !tela.includes("Histórico ligado: ele lembra"));

  const grupos = (tela.match(/class="grupo"/g) || []).length;
  // Entrada com chave 2026-12-30: o cartao de entrada e o
  // 9o grupo neon; as 8 ferramentas continuam as mesmas.
  confere("cada ferramenta no seu grupo (10 grupos com a entrada e o WhatsApp)", grupos === 10);
  confere("borda neon azul ao redor dos grupos",
    tela.includes(".grupo{border:1px solid #00cfff") &&
    tela.includes("box-shadow:0 0 10px rgba(0,207,255"));
  for (const titulo of ["🔑 Chave", "📊 Memória", "✍️ Alimentar texto",
    "🔎 Buscar", "📂 Enviar arquivo", "🕘 Histórico", "📋 Resultado"])
    confere("grupo " + titulo, tela.includes(titulo));

  const ids = ["chave", "recado-chave", "memoria-marcador", "memoria-barra",
    "memoria-texto", "titulo", "texto", "pergunta", "arquivo-titulo",
    "arquivo-etiquetas", "arquivo", "recado-arquivo", "ultima-imagem",
    "chat-pergunta", "chat-foto", "chat-foto-previa", "chat-foto-tirar",
    "chat-resposta", "chat-meta", "chat-fontes", "chat-imagem",
    "chat-video", "chat-historico-recado", "saida"];
  confere("todos os ids continuam na tela",
    ids.every((id) => tela.includes('id="' + id + '"')));
  const funcoes = ["salvarChave()", "apagarChave()", "alimentar()",
    "buscar()", "enviarArquivo()", "mostrarUltimaImagem()",
    "escolherFotoChat()", "tirarFotoChat()", "enviarChat()",
    "limparHistorico()", "verMemoria();"];
  confere("todas as funcoes continuam ligadas",
    funcoes.every((f) => tela.includes(f)));

  const memoria = await fetch(base + "/memoria").then((r) => r.json());
  confere("marcador continua so numeros sem chave",
    typeof memoria.usado === "number" && !("ultimos" in memoria));
  const semChave = await fetch(base + "/documentos");
  confere("porta protegida continua 401 sem chave", semChave.status === 401);

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  process.exit(passou === total ? 0 : 1);
});
