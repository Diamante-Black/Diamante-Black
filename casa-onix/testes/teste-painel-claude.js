// Painel do Claude: barra, quantidade, falta, erros, cotas.
const fs = require("fs");
const path = require("path");
const tela = fs.readFileSync(path.join(__dirname, "..",
  "public", "index.html"), "utf8");
let ok = 0, total = 0;
function prova(nome, cond) {
  total++;
  if (cond) { ok++; console.log("ok -", nome); }
  else console.log("FALHOU -", nome);
}
const ini = tela.lastIndexOf("function mostrarBiblioteca(");
const fim = tela.indexOf("async function chamarBiblioteca(");
const caixa = { innerHTML: "" };
global.document = { getElementById: () => caixa };
eval(tela.slice(ini, fim));
mostrarBiblioteca({
  pedacos: [1140, 1841], imagens: [7, 7], videos: [1, 1],
  varredura: { estado_texto: "pausado_limite", rodando: false,
    pausa_ate: Date.now() + 60000, erro: "Gemini respondeu 429" },
  fundo: {},
  cotas: [
    { tem_chave: true, chamadas_hoje: 49, erros_hoje: 11,
      ultimo_429: Date.now(), ultimo_modelo: "gemini-embedding-001" },
    { tem_chave: true, chamadas_hoje: 15, erros_hoje: 4,
      ultimo_429: Date.now(), ultimo_modelo: "gemini-embedding-001" }],
  gemini_estado: ["ok", "ok"],
  gemini_diagnostico: [{ codigo: 200 }, { codigo: 200 }],
  cota_google: "A API gratis nao mostra a cota restante"
});
const h = caixa.innerHTML;
prova("estado pausado no limite", h.includes("Pausado no limite"));
prova("barra com %", h.includes("barra-neon") && h.includes("%</b>"));
prova("quantidade e falta por tipo",
  h.includes("1140") && h.includes("faltam <b>701</b>"));
prova("erros visiveis", h.includes("Erros e avisos") &&
  h.includes("Gemini respondeu 429"));
prova("cota das duas Gemini visivel",
  h.includes("Primeira Gemini") && h.includes("Segunda Gemini") &&
  h.includes("Chamadas hoje: <b>49</b>"));
mostrarBiblioteca({
  pedacos: [10, 10], imagens: [1, 1], videos: [1, 1],
  varredura: {}, fundo: {}, cotas: [], gemini_estado: [],
  gemini_diagnostico: []
});
prova("finalizado quando tudo pronto",
  caixa.innerHTML.includes("Finalizado"));
console.log(ok + "/" + total);
process.exit(ok === total ? 0 : 1);
