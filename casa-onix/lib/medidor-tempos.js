// Medidor de tempos (recado da Turquesa, 2027-01-02):
// so medir, sem mudar comportamento. Uma linha por
// mensagem/rota no log do Render, so numeros e rotulo
// fechado (nivel/caminho/rota): nunca texto de ninguem,
// nunca numero, nunca pergunta nem resposta.
// Arquivo novo separado; whatsapp.js e server.js so
// chamam daqui.

const NIVEIS = ["so_pai", "familia", "publico"];
const ROTULOS = ["completo", "rapido", "buscar",
  "documentos", "whatsapp"];

function numero(v) {
  const n = Math.round(Number(v) || 0);
  return n > 0 ? n : 0;
}
function rotulo(v, lista) {
  return lista.includes(v) ? v : lista[lista.length - 1];
}

// Medidor de uma mensagem: somar() junta etapas que ja
// vem medidas (busca/cerebro do chat); fim() fecha a
// conta: outro_ms e o que sobra do total (preparo,
// historico, voz, espera fora das etapas nomeadas) --
// e esse resto que hoje nao aparece em log nenhum.
function criarMedidor(opcoes = {}) {
  const agora = opcoes.agora || Date.now;
  const inicio = agora();
  const etapas = {};
  let nivel = "publico", caminho = "completo";
  return {
    somar(etapa, ms) {
      etapas[etapa] = numero(etapas[etapa]) + numero(ms);
    },
    marcar(novoNivel, novoCaminho) {
      if (novoNivel) nivel = rotulo(novoNivel, NIVEIS);
      if (novoCaminho) caminho = rotulo(novoCaminho,
        ["completo", "rapido"]);
    },
    tem(etapa) { return numero(etapas[etapa]) > 0; },
    fim() {
      const total = numero(agora() - inicio);
      const nomeadas = numero(etapas.fila_ms) +
        numero(etapas.responder_ms) +
        numero(etapas.envio_ms);
      const restoResponder = Math.max(0,
        numero(etapas.responder_ms) -
        numero(etapas.busca_ms) -
        numero(etapas.cerebro_ms));
      return { nivel, caminho,
        fila_ms: numero(etapas.fila_ms),
        responder_ms: numero(etapas.responder_ms),
        busca_ms: numero(etapas.busca_ms),
        cerebro_ms: numero(etapas.cerebro_ms),
        resto_responder_ms: restoResponder,
        envio_ms: numero(etapas.envio_ms),
        outro_ms: Math.max(0, total - nomeadas),
        total_ms: total };
    },
  };
}

function registrarLinha(dados) {
  console.log("[diamante-black][tempo-onix] " +
    JSON.stringify(dados));
}

// Rota que a Casa chama (/buscar, /documentos): mede a
// rota inteira e devolve o resultado do jeito que veio.
// Erro sobe igual, so fica registrado com erro:1.
async function medirRota(rota, nivel, trabalho, contar) {
  const inicio = Date.now();
  try {
    const resultado = await trabalho();
    registrarLinha({ rota: rotulo(rota, ROTULOS),
      nivel: rotulo(nivel, NIVEIS),
      total_ms: numero(Date.now() - inicio),
      itens: numero(contar ? contar(resultado) : 0) });
    return resultado;
  } catch (erro) {
    registrarLinha({ rota: rotulo(rota, ROTULOS),
      nivel: rotulo(nivel, NIVEIS),
      total_ms: numero(Date.now() - inicio), erro: 1 });
    throw erro;
  }
}

module.exports = { criarMedidor, registrarLinha,
  medirRota };
