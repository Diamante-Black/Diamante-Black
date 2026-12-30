// Prova do marcador atualizando sozinho (2026-12-30, pedido
// do pai): depois de enviar arquivo, alimentar texto, limpar
// historico e conversar no chat, a tela chama verMemoria(true)
// sem recarregar a pagina. Silencioso: se a contagem falhar,
// o marcador fica com o numero anterior, sem erro feio.
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste";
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
  const pagina = await fetch(base + "/").then((r) => r.text());

  const chamadas = (pagina.match(/verMemoria\(true\)/g) || []).length;
  // Guardar pelo chat 2026-12-30: a nova versao do
  // enviarChat tambem atualiza o marcador depois de
  // guardar foto/video, entao sao 5 chamadas silenciosas
  // (as 4 acoes de sempre + o chat novo). Assercao antiga
  // exigia exatamente 4; agora exige pelo menos as 4.
  confere("tela atualiza o marcador nas 4 acoes (chamadas silenciosas)",
    chamadas >= 4);
  confere("alimentar texto atualiza so no sucesso",
    pagina.includes("if(ok)verMemoria(true);"));
  // 2026-12-30: entre o recado e o marcador entrou o
  // limpar campos no sucesso (pedido do pai).
  confere("enviar arquivo atualiza depois do recado de sucesso",
    pagina.includes("'Nada entrou, sem inventar.';\n    if((resultado.entrou||[]).length)limparCamposArquivo();\n    verMemoria(true);"));
  confere("limpar historico atualiza depois de limpar",
    pagina.includes("troca(s) apagada(s)). Ele lembra das próximas 20.';\n    verMemoria(true);"));
  confere("chat atualiza depois da resposta (historico muda)",
    pagina.includes("vid.style.display='block';}\n    }\n    verMemoria(true);"));
  confere("marcador continua carregando sozinho ao abrir",
    pagina.includes("\nverMemoria();") &&
    pagina.includes("fetch('/memoria')"));

  // Silencioso de verdade: roda a funcao da tela com fetch
  // falhando e confere que o numero anterior fica.
  const inicio = pagina.indexOf("async function verMemoria(silencioso){");
  const fim = pagina.indexOf("\nverMemoria();", inicio);
  const codigo = pagina.slice(inicio, fim);
  const texto = { textContent: "🟢 2.2 MB de 512.0 MB (0.4%) · 📚 3" };
  const barra = { value: 0.4 };
  const documentStub = { getElementById: (id) =>
    id === "memoria-texto" ? texto : barra };
  const fetchFalha = async () => { throw new Error("rede caiu"); };
  const verMemoria = new Function("document", "fetch",
    codigo + "\nreturn verMemoria;")(documentStub, fetchFalha);
  await verMemoria(true);
  confere("falha silenciosa mantem o numero anterior, sem erro feio",
    texto.textContent === "🟢 2.2 MB de 512.0 MB (0.4%) · 📚 3" &&
    barra.value === 0.4);
  await verMemoria();
  confere("chamada normal continua avisando a falha honesta",
    texto.textContent.includes("falha honesta"));

  const memoria = await fetch(base + "/memoria");
  const d = await memoria.json();
  confere("/memoria continua aberto so numeros",
    memoria.status === 200 && typeof d.usado === "number" &&
    !("ultimos" in d));
  const documentos = await fetch(base + "/documentos");
  confere("outras portas continuam 401 sem chave",
    documentos.status === 401);

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  process.exit(passou === total ? 0 : 1);
});
