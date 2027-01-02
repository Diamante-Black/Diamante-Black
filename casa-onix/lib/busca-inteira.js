// A busca que a Casa chama (/buscar) olhava so os 200
// pedacos mais novos. Agora procura no armario inteiro,
// que a prontidao ja deixa na memoria.
const { Armario } = require("./armario");
require("./prontidao");
const buscarAntes = Armario.prototype.buscar;

Armario.prototype.buscar = async function (
    pergunta, nivel = "publico", limite = 6) {
  if (!this.db)
    return buscarAntes.call(this, pergunta, nivel, limite);
  return this.buscarInteiro(pergunta, nivel, limite);
};
