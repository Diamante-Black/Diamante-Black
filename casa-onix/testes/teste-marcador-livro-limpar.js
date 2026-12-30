// Prova 2026-12-30 (print do pai): tabela de emojis e
// teste nao marcam como livro no marcador; livro de
// verdade (PDF/etiqueta livro) conta separado de
// documento. E campo do Arquivo limpa sozinho depois de
// enviar com sucesso, mantendo na falha.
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
  const cab = { "content-type": "application/json",
    "x-onix-key": "chave-admin-de-teste" };
  const alimenta = (corpo) => fetch(base + "/alimentar",
    { method: "POST", headers: cab,
      body: JSON.stringify({ nivel: "so_pai", ...corpo }) });

  await alimenta({ titulo: "Crime e Castigo", fonte: "crime.pdf",
    etiquetas: ["livro"], texto: "Raskolnikov " + "historia do livro ".repeat(30) });
  await alimenta({ titulo: "O Pequeno Principe",
    fonte: "pequeno.pdf", etiquetas: ["livro", "documento"],
    texto: "desenha-me um carneiro " + "historia do principe ".repeat(30) });
  await alimenta({ titulo: "Tabela de emojis do Diamante Black",
    fonte: "tabela.txt", etiquetas: ["emoji", "conversa"],
    texto: "emoji alegre sorrindo " + "emoji alegre ".repeat(20) });
  await alimenta({ titulo: "Teste do Louro", fonte: "alimentar",
    etiquetas: ["teste"], texto: "teste do louro no armario" });

  const d = await fetch(base + "/memoria").then((r) => r.json());
  const docs = (d.itens || []).find((i) => i.nome === "documentos");
  confere("marcador: 2 livros de verdade", d.livros === 2);
  confere("marcador: 4 documentos no total",
    !!docs && docs.quantidade === 4);
  confere("marcador aberto sem titulos",
    !JSON.stringify(d).includes("Tabela de emojis"));

  const pagina = await fetch(base + "/").then((r) => r.text());
  confere("tela: livro 📚 separado de documento 📄",
    pagina.includes("documentos:'📄'") &&
    pagina.includes("partesContagem.unshift('📚 '+d.livros)"));
  confere("tela: limparCamposArquivo limpa os tres campos",
    pagina.includes("function limparCamposArquivo()") &&
    pagina.includes("titulo.value=''") &&
    pagina.includes("etiquetas.value=''") &&
    pagina.includes("campo.value=''"));
  confere("tela: so limpa quando algo entrou (sucesso)",
    pagina.includes(
      "if((resultado.entrou||[]).length)limparCamposArquivo();"));
  const trechoFalha = pagina.slice(pagina.indexOf("}catch(erro){recadoArquivo"));
  confere("tela: falha nao limpa (campos ficam pra tentar)",
    !trechoFalha.slice(0, 200).includes("limparCamposArquivo"));

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  process.exit(passou === total ? 0 : 1);
});
