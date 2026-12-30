# Casa do Ônix

Segundo armário do Diamante Black: serviço próprio no Render,
MongoDB novo e limpinho, portas protegidas para alimentar,
buscar, listar e corrigir. Sem Chave Mestra, sem cópia de
chave de API da Casa da Turquesa.

## Portas
- `GET /health` — pública, diz se está de pé e qual banco usa.
- `POST /alimentar` — só chave admin; texto em pedaços, ficha
  completa e impressão digital contra duplicado.
- `POST /corrigir` — só chave admin; correção vira regra só-pai.
- `POST /buscar` — chave admin ou chave de ligação da Turquesa;
  ligação nunca puxa memória só-pai.
- `GET /documentos` e `GET /estado` — admin ou ligação.

## Variáveis (só no Render, uma por vez)
`MONGODB_URI`, `MONGODB_DB=diamante_black_onix`,
`ONIX_ADMIN_KEY`, `LIGACAO_TURQUESA_KEY`,
`DIAMANTE_BLACK_LIGADO=sim`, `NIVEL_PADRAO_MEMORIA=so_pai`.
Sem `MONGODB_URI`, roda em memória local só para teste e o
`/health` diz isso com honestidade.

## Prova
`npm test` — 9 provas locais: health, 401 sem chave, alimentar
em pedaços, duplicado, só-pai segurado da ligação, busca do
final do livro, segredo barrado, correção virando regra, estado.
