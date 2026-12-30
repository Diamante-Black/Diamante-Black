// Prova da entrada com chave (2026-12-30, pedido do pai,
// igual a Turquesa). Chave de teste inventada so aqui,
// nunca a do pai. Painel escondido ate entrar; errada nao
// entra; certa entra; sair volta; marcador aberto so
// numeros; portas continuam 401 sem chave.
process.env.ONIX_ADMIN_KEY = "chave-admin-de-teste-entrada";
process.env.DIAMANTE_BLACK_KEY = "chave-diamante-de-teste-entrada";
process.env.LIGACAO_TURQUESA_KEY = "chave-ligacao-de-teste";
delete process.env.MONGODB_URI;
const { servidor } = require("../server");

let passou = 0, total = 0;
function confere(nome, condicao) {
  total++;
  if (condicao) { passou++; console.log("OK  ", nome); }
  else console.log("FALHOU", nome);
}
async function entrar(base, chave) {
  const r = await fetch(base + "/entrar", {
    method: "POST",
    headers: { "content-type": "application/json",
      ...(chave ? { "x-onix-key": chave } : {}) },
    body: JSON.stringify({}),
  });
  return { status: r.status, corpo: await r.json().catch(() => ({})) };
}

servidor.listen(0, async () => {
  const base = "http://127.0.0.1:" + servidor.address().port;
  const tela = await fetch(base + "/").then((r) => r.text());

  confere("entrada aparece: cartao, texto curto, campo e Entrar",
    tela.includes('id="entrada"') &&
    tela.includes("🔑 Diamante Black") &&
    tela.includes("Digite sua chave para entrar. Ela fica só neste aparelho.") &&
    tela.includes('id="entrada-chave" type="password"') &&
    tela.includes('onclick="entrar()">Entrar</button>'));
  confere("painel escondido ate entrar, grupos neon intactos",
    tela.includes('<div id="painel" style="display:none">') &&
    tela.includes("💬 Chat — converse com Diamante Black") &&
    tela.includes("📂 PDF TXT ZIP código vídeos até 5 minutos, imagens só") &&
    (tela.match(/class="grupo"/g) || []).length === 10);
  confere("sair/apagar volta pra entrada, salva confere sozinha",
    tela.includes('onclick="sair()">Sair</button>') &&
    tela.includes("function apagarChave(){sair();}") &&
    tela.includes("entradaAutomatica") &&
    tela.includes("A chave salva não vale mais"));

  const sem = await entrar(base, "");
  confere("/entrar sem chave: erro simples, nao entra",
    sem.status === 401 && sem.corpo.erro === "chave não confere" &&
    !("ok" in sem.corpo));
  const errada = await entrar(base, "chave-errada-de-teste");
  confere("chave errada nao entra e nao vaza segredo",
    errada.status === 401 &&
    !JSON.stringify(errada.corpo).includes("de-teste-entrada"));
  const certaAdmin = await entrar(base, "chave-admin-de-teste-entrada");
  confere("chave admin certa entra, so ok na resposta",
    certaAdmin.status === 200 && certaAdmin.corpo.ok === true &&
    Object.keys(certaAdmin.corpo).length === 1);
  const certaDiamante = await entrar(base, "chave-diamante-de-teste-entrada");
  confere("chave do Diamante Black certa entra",
    certaDiamante.status === 200 && certaDiamante.corpo.ok === true);
  const peloCorpo = await fetch(base + "/entrar", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ chave: "chave-diamante-de-teste-entrada" }),
  });
  confere("chave pelo corpo tambem confere", peloCorpo.status === 200);

  const painelComDiamante = await fetch(base + "/documentos",
    { headers: { "x-onix-key": "chave-diamante-de-teste-entrada" } });
  confere("painel funciona com a chave do Diamante Black",
    painelComDiamante.status === 200);

  const memoria = await fetch(base + "/memoria").then((r) => r.json());
  confere("marcador continua aberto so numeros",
    typeof memoria.usado === "number" && !("ultimos" in memoria));
  const saude = await fetch(base + "/health");
  confere("health continua aberto", saude.status === 200);
  for (const porta of ["/documentos", "/estado", "/videos", "/historico"]) {
    const r = await fetch(base + porta);
    confere("porta " + porta + " continua 401 sem chave", r.status === 401);
  }

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  process.exit(passou === total ? 0 : 1);
});
