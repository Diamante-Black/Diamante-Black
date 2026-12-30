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

## Item 3: chat de teste
- `POST /chat` — admin ou ligação (ligação rebaixada para
  família, item 4 segue decisão do pai). Pergunta de gente,
  resposta de gente, sem JSON cru na tela.
- Contagem/lista de livros conta documentos do armário
  respeitando nível e diz os nomes, sem inventar.
- Busca no armário inteiro em lotes (não só os últimos 200
  pedaços), mantendo só os melhores trechos na memória.
- Pedido de capa/imagem devolve a referência da imagem
  guardada para a tela mostrar, respeitando nível.
- Cérebro e personalidade vivem na Casa da Turquesa. Para
  ligar: `CASA_TURQUESA_URL` (endereço da Casa),
  `DIAMANTE_BLACK_KEY` (chave-filha criada na Casa, valor só
  no Render) e `CASA_CHAT_CAMINHO` (caminho exato da porta
  de conversa; padrão `/diamante-black/conversar`, a
  confirmar com a Turquesa). A chave vai no cabeçalho
  `x-diamante-black-key`, nunca em log.
- Sem essas variáveis, ou se a Casa falhar, o chat devolve
  os trechos do armário com aviso honesto, sem fingir IA.
- Prova: `node testes/teste-chat.js` — 10 provas locais.
