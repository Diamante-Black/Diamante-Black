// A cada 30s o treino baixava todos os vetores so pra
// descobrir que nao tinha nada novo. Agora conta antes:
// contar nao baixa os pedacos. Mudou a conta, treina
// como sempre.
const rede = require("./rede");
const treinarInteiro = rede.treinar;

rede.treinar = async function (armario, opcoes) {
  if (armario && armario.db) {
    const salva = await armario.col("rede")
      .findOne({ _id: "parentesco" },
        { projection: { acerto: 1, pedacos: 1 } });
    if (salva) {
      const total = await armario.col("pedacos")
        .countDocuments({ vetor: { $type: "binData" } });
      if (Math.min(total, 5000) === salva.pedacos)
        return { acerto: salva.acerto,
          pedacos: salva.pedacos, ja_treinada: true };
    }
  }
  return treinarInteiro(armario, opcoes);
};
