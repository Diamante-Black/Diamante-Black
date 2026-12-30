// Prova do marcador de memoria (2026-12-30, decisao do pai):
// aberto sem chave, compacto, so numeros, SEM titulos.
// Ultimos so atras da chave admin; tela sem lista de titulos;
// outras portas continuam 401 sem chave.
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
  const TITULO = "Segredo So Pai Marcador XYZ";

  const alimentou = await fetch(base + "/alimentar", {
    method: "POST",
    headers: { "content-type": "application/json",
      "x-onix-key": "chave-admin-de-teste" },
    body: JSON.stringify({ titulo: TITULO, nivel: "so_pai",
      texto: "conteudo guardado para provar o marcador de memoria" }),
  });
  confere("alimentou documento so-pai de titulo conhecido",
    alimentou.status === 200);

  const aberta = await fetch(base + "/memoria");
  const textoAberto = await aberta.text();
  const d = JSON.parse(textoAberto);
  confere("/memoria sem chave responde 200", aberta.status === 200);
  confere("so numeros: usado/limite/porcento presentes",
    typeof d.usado === "number" && d.limite === 512 * 1024 * 1024 &&
    typeof d.porcento === "number");
  confere("porcento certo (usado/limite)",
    Math.abs(d.porcento - Math.round(d.usado / d.limite * 1000) / 10) < 0.001);
  const docs = (d.itens || []).find((i) => i.nome === "documentos");
  confere("itens com quantidade/bytes/na_semana",
    !!docs && docs.quantidade >= 1 && docs.bytes > 0 &&
    typeof docs.na_semana === "number");
  confere("titulo so-pai NAO vaza na resposta aberta",
    !textoAberto.includes(TITULO) && !("ultimos" in d));

  const comAdmin = await fetch(base + "/memoria",
    { headers: { "x-onix-key": "chave-admin-de-teste" } }).then((r) => r.json());
  confere("com chave admin, ultimos aparecem (atras da chave)",
    Array.isArray(comAdmin.ultimos) &&
    comAdmin.ultimos.some((u) => u.titulo === TITULO));

  const pagina = await fetch(base + "/").then((r) => r.text());
  confere("tela tem marcador compacto carregando sozinho",
    pagina.includes('id="memoria-marcador"') &&
    pagina.includes("verMemoria();") &&
    pagina.includes("fetch('/memoria')"));
  confere("tela sem lista de titulos e sem botao do marcador",
    !pagina.includes("Últimos que entraram") &&
    !pagina.includes("Ver memória") &&
    !pagina.includes("d.ultimos"));

  for (const porta of ["/documentos", "/estado", "/videos", "/historico"]) {
    const r = await fetch(base + porta);
    confere("porta " + porta + " continua 401 sem chave", r.status === 401);
  }

  console.log("\n" + passou + "/" + total + " provas passaram");
  servidor.close();
  process.exit(passou === total ? 0 : 1);
});
