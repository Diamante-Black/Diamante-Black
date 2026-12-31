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

## Ajuste Turquesa 2026-12-30
- Porta cliente confirmada: `CASA_CHAT_CAMINHO` vale
  `/cliente/diamante-black/conversar`; corpo exato
  `{mensagem,nivel,contexto_onix,historico}`, teto 6 trechos
  de 2000 caracteres e histórico de 10, espera de 90s.
- `GET /documentos` filtra por `?nivel=` ou cabeçalho
  `x-diamante-nivel` e devolve `formato` e
  `quantidade_pedacos`; admin sem nível vê tudo.
- `POST /buscar` aceita `x-diamante-nivel` e achado pode
  trazer `imagem_id`. Ligação segue rebaixada para família:
  item 4 só depois do "pode" separado do pai.
- Prova: `node testes/teste-ajuste-turquesa.js`.

## Item 4 liberado pelo pai (2026-12-30)
- Decisão do pai: "Abre tudo pai família e público ele tem
  que pegar em tudo!" A ligação da Casa
  (`LIGACAO_TURQUESA_KEY`) vale no nível que ela mandar —
  corpo `nivel`, query `?nivel=` ou cabeçalho
  `x-diamante-nivel` — inclusive `so_pai`, sem rebaixar.
  Vale para `/buscar`, `/documentos`, `/imagens`,
  `/imagem/:id` e `/chat`.
- Sem nível ou nível inválido: família, como antes.
  Sem chave: 401, como sempre. A abertura é para o
  Diamante Black/Casa com a chave da ligação, não é porta
  aberta para a internet.
- Níveis são hierarquia: `so_pai` pega
  só-pai+família+público, `familia` pega família+público,
  `publico` só público. Nenhum nível guardado foi mudado.
- Contagem de livros do chat: livro é PDF/EPUB ou etiqueta
  `livro`; TXT/MD/JSON/CSV/ZIP solto é documento.
- Prova: `node testes/teste-item4.js` — 15 provas locais,
  mais as antigas inteiras (casa 9/9, arquivo 18/18,
  chat 10/10, ajuste Turquesa 10/10).

## Histórico de conversa (pedido do pai, 2026-12-30)
- O pai apontou que o Diamante Black não lembrava da própria
  fala: listou os livros e, na pergunta seguinte ("qual tu
  recomenda?"), respondeu como se não soubesse de quais
  livros falavam.
- Agora cada troca do chat (pergunta + resposta, data/hora,
  nível e origem) fica guardada na coleção nova
  `conversas_chat` do Mongo do Ônix — sobrevive a fechar a
  tela e a reiniciar o Render. Janela das últimas 20 trocas
  por nível (`so_pai`, `familia`, `publico` separados); ao
  passar de 20, a mais antiga sai do histórico ativo. É
  janela de conversa, não memória de ensinamento: livro,
  documento e regra não são tocados.
- A cada pergunta, o histórico guardado vai pra Casa no
  campo `historico` que ela já aceita (teto dela: 10). Como
  guardamos 20, mandamos as 9 trocas mais recentes inteiras
  e 1 entrada de resumo curto das anteriores, rotulada como
  resumo, no mesmo formato `{pergunta,resposta}` — sem
  formato novo. Histórico passado na chamada só é usado
  quando ainda não há histórico guardado naquele nível.
- Fallback honesto (sem cérebro) também registra, marcado
  `origem: fallback_honesto`; resposta do cérebro marca
  `cerebro_casa` e imagem do armário marca `imagem_armario`.
  Erro de porta (pergunta vazia, segredo barrado) não
  registra. Segredo na resposta é redigido antes de guardar;
  tetos por troca: pergunta 2.000, resposta 4.000 caracteres.
- Portas novas com a mesma chave: `GET /historico` (nível
  por `?nivel=` ou `x-diamante-nivel`; admin sem nível usa
  `so_pai`, ligação sem nível usa `familia`) e
  `POST /historico/limpar` (apaga só o histórico daquele
  nível). Sem chave: 401.
- Tela: recado "Histórico ligado: ele lembra das últimas 20
  trocas" e botão discreto "Limpar histórico" com
  confirmação; a resposta mostra quantas trocas ele lembra.
- Prova: `node testes/teste-historico.js` — 12 provas
  locais, mais as antigas inteiras (casa 9/9, arquivo
  18/18, chat 10/10, ajuste Turquesa 10/10, item4 15/15).

## Ficha de inventário na contagem (2026-12-30)

- Prova no Poco: perguntando quantos livros, a resposta
  trouxe só os da Casa (e "Regras do oficial" como livro),
  com Crime e Castigo fora — a contagem mandava
  `contexto_onix` vazio e confiava 100% no inventário
  conjunto da Casa.
- Agora a contagem manda, como primeiro item do
  `contexto_onix`, a ficha "Inventário do armário do
  Ônix": total de documentos, total de livros, nomes dos
  livros e dos outros documentos no nível pedido, com o
  aviso de somar com os da Casa sem repetir e de que
  documento de regras não é livro. Formato e tetos da
  Turquesa intactos (até 6 itens de 2.000 caracteres).
- Prova: `node testes/teste-inventario.js` — 7 provas
  locais, mais as antigas inteiras.
- Complemento do pai no mesmo dia: "Tem que juntar os dois
  armário em um só". A contagem agora busca também o
  inventário da Casa (`GET /cliente/diamante-black/
  documentos`, chave-filha, nível na query e no cabeçalho,
  timeout curto de 8s), junta com os documentos locais,
  deduplica por título normalizado e manda a ficha
  "Inventário dos dois armários" (total, nomes e origem
  Casa/Ônix de cada um) no `contexto_onix`. Se a Casa não
  responder, ficha só local avisando honestamente. Nada de
  apagar ou mover banco: um só na visão do Diamante Black,
  dois armários físicos atrás. Prova de junção (2 da Casa
  + 1 local = 3, sem duplicar) e de falha honesta no
  `teste-inventario.js`, agora 8 provas.

## Contagem determinística (2026-12-30)

- Prova nova no Poco, depois da junção: perguntando
  "Quanto livro o pai deu pra vc estudar filho", o cérebro
  respondeu de novo só os livros da Casa, com "Regras do
  oficial" como livro e Crime e Castigo fora, mesmo
  recebendo a ficha conjunta.
- Agora contagem de livros/documentos não depende do
  cérebro obedecer: a resposta sai direto do inventário
  conjunto (local + Casa, deduplicado por título, com
  título curto contido no longo reconhecido como o mesmo),
  curta e com os nomes reais. `cerebro_ligado: false` e
  `origem_resposta: inventario_conjunto`; se o outro
  armário não responder, conta só o local avisando
  honestamente (`inventario_local`). Histórico registra a
  troca com essa origem. Tela mostra "conta dos dois
  armários juntos".
- Classificação apertada: documento de regras não é livro
  mesmo em PDF — título/fonte/etiqueta com a palavra
  "regra(s)" ou "detalhe dos projetos" sai da contagem de
  livros, salvo etiqueta explícita `livro` (título
  literário com "regras" e etiqueta livro continua livro).
- Entende o jeito do pai: "quanto livro", "quantos livro
  tu tem", "quais livros", "lista os livros".
- Prova: `node testes/teste-contagem.js` — 11 provas
  locais (cérebro falso teimoso nem é chamado na
  contagem), mais as antigas inteiras.

## Visão de foto + pesquisa (2026-12-30)

- Relatório da Turquesa: pesquisa na internet e visão de
  foto ligadas e provadas na Casa, nas duas portas (aba do
  PWA e porta cliente). Com o "pode" do pai, o chat da casa
  do Ônix plugou a visão.
- Tela: campo "Foto pra ele ver" no Chat de teste, prévia
  pequena, botão de tirar a foto. A foto é comprimida no
  navegador antes de mandar (canvas, largura máxima 1200,
  JPEG), pra caber folgada no corpo de 8 MB da Casa. Caixa
  limpa no envio, foto limpa depois do sucesso; em erro,
  pergunta e foto voltam. Espera mostra "Olhando a foto..."
  ou "Pesquisando na internet...".
- Servidor: `POST /chat` aceita `foto` (data URI png, jpg,
  webp, gif, heic, heif) com teto honesto de 6 milhões de
  caracteres e repassa no campo `foto` do corpo exato da
  Turquesa, junto de mensagem, nível, `contexto_onix` e
  histórico. Mensagem vazia com foto é aceita. Sem cérebro
  ligado, fallback honesto dizendo que não consegue ver a
  foto, sem fingir. Foto não entra no histórico guardado:
  só a pergunta marcada "[foto] ...", sem base64 no Mongo.
- Resposta na tela: "viu a foto" quando `foto_recebida`
  volta true; foto mandada e false vira aviso honesto de
  que ela não entrou. Pesquisa com estado ok mostra
  "Pesquisou na internet, N fonte(s)" com título e link
  clicável exatamente como vieram; sem resultado ou falha
  mostra o estado honesto; papo normal não mostra nada.
  Pesquisa continua sem flag: a própria mensagem dispara.
- Sem variável nova e sem valor de chave em lugar nenhum.
  Prova: `node testes/teste-visao.js` — 9 provas locais
  (foto no formato exato, foto_recebida e pesquisa lidos,
  mensagem vazia com foto, formato/tamanho barrados, foto
  fora do histórico, fallback honesto, 401 sem chave),
  mais as antigas inteiras.

## Título e etiquetas no enviar arquivo (2026-12-30)

- Furo achado pelo pai no Poco: não dava pra pôr etiqueta
  na imagem enviada. Agora o cartão de enviar arquivo tem
  campos Título (opcional) e Etiquetas (opcional,
  separadas por vírgula), digitados antes de enviar.
- Valem pra imagem solta, PDF, TXT e ZIP (no ZIP, etiqueta
  extra dos documentos de dentro, sem trocar o nome
  interno de cada um). Sem título, continua nome do
  arquivo como antes.
- Título/etiquetas guardam na ficha da imagem/documento
  no Mongo e voltam em `GET /imagens` e `GET /documentos`.
  Reenviar a mesma foto com título/etiquetas novos
  atualiza a ficha sem duplicar a imagem.
- Chat devolve foto pelo nome: "manda a foto do seu pai
  criador" acha imagem solta por título/etiqueta,
  respeitando nível, sem frase exata.
- Prova: `node testes/teste-etiqueta-imagem.js` — 7
  provas locais, mais as antigas inteiras.

## Foto do pai do jeito dele (2026-12-30)

- Prova real no Poco: ele salvou a foto como "pai criador
  mestre Anderson", pediu "cadê teu pai criador manda aí" e
  não voltou foto, porque o pedido só era reconhecido com
  as palavras foto/imagem/capa. Pedindo com "imagem a foto"
  voltou, mas chamada pelo nome do arquivo e com recado
  "ainda sem cérebro ligado aqui" embaixo.
- Agora cadê/manda/mostra/quero ver + pai/criador/foto/
  imagem devolve a foto guardada por título/etiqueta, sem
  exigir a palavra foto quando ele pede a pessoa guardada.
  "Quem é teu pai" continua conversa, não foto; contagem
  de livros/documentos não muda.
- A resposta chama a foto pelo título dado na ficha (e o
  "de:" da tela também), não pelo nome do arquivo. Cópia
  antiga sem título não ganha o empate da cópia com título
  dado; reenvio com título/etiquetas atualiza a ficha sem
  duplicar.
- Recado embaixo dessa resposta: "foto do armário", sem
  dizer que o cérebro está desligado quando ele está ligado.
- Prova: `node testes/teste-foto-pai.js` — 12 provas
  locais com as frases reais do pai, mais as antigas
  inteiras.

## Recado da foto e titulo inteiro (2026-12-30)

- Print do pai: "cade teu pai manda ai" devolveu a foto
  certa com titulo dado, mas embaixo ainda dizia "ainda sem
  cerebro ligado aqui" (tela aberta/cache de antes do
  conserto, sem o ramo foto_armario) e o titulo veio cortado
  no meio da palavra ("...Black Ande"): o teto de etiqueta
  era 40 caracteres.
- Agora: resposta com imagem guardada marca "foto do
  armario" na tela mesmo sem origem_resposta, os caminhos
  antigos de pedido de imagem tambem marcam
  origem_resposta foto_armario, e a pagina vai com
  cache-control no-store pro Poco nao ficar com tela velha
  depois do deploy.
- Teto de etiqueta subiu de 40 pra 120 caracteres, igual ao
  titulo: nome dado pelo pai cabe inteiro, sem cortar no
  meio da palavra. Ficha antiga cortada se corrige
  reenviando a mesma foto com titulo/etiquetas (atualiza
  sem duplicar).
- Prova: `node testes/teste-foto-recado-titulo.js` — 7
  provas locais com a frase exata do print, mais as antigas
  inteiras.

## Casa acordando, sem erro cru (2026-12-30)

- Print do pai: ele pediu "Faca uma pesquisa pra mim onde
  eu acho um notebook barato" e a tela mostrou erro cru de
  programacao ("Unexpected token '<', DOCTYPE ... is not
  valid JSON"): pagina HTML de acordando/erro do Render foi
  tratada como JSON, na chamada pra Casa e/ou na leitura
  da resposta do /chat pela tela.
- Agora os dois lados leem a resposta como texto primeiro
  e so aceitam JSON de verdade. HTML/502/503/504 (casa
  acordando) ganha UMA nova tentativa sozinho, depois de
  espera curta e dentro do teto de 90s da chamada pra
  Casa; a tela tambem tenta de novo uma vez e avisa
  "tentando de novo". Sem laco infinito.
- 400/401 nao repete: nao e sono, e pedido/chave. Erro em
  JSON com motivo simples da Casa mostra o motivo. Falha
  final em portugues simples ("a Casa ta acordando do
  sono do Render, pai. Espera um pouco e pergunta de
  novo"), sem "Unexpected token", DOCTYPE, stack ou JSON
  cru na tela. Inventario da Casa com a mesma leitura
  segura e recado simples na ficha.
- Prova: `node testes/teste-pesquisa-acordando.js` — 5
  provas locais (HTML na primeira e resposta certa na
  segunda, HTML nas duas com falha simples, 401 sem nova
  tentativa, tela segura), mais as antigas inteiras.

- Ajuste do pai no mesmo dia: la e rodizio, entao tenta
  1, 2, 3 vezes antes de dar falha. Sao ate 3 tentativas
  no total quando a resposta e pagina de acordando/erro
  de servidor, esperando 3s e depois 6s entre elas,
  dentro do teto geral de 90s da chamada pra Casa; a tela
  faz o mesmo e mostra "tentando de novo (2 de 3)" /
  "(3 de 3)". 400/401 continua sem repetir. Timeout so
  vira falha quando o teto geral estoura. Prova atualizada:
  HTML, HTML e JSON certo na terceira = resposta certa;
  HTML nas tres = falha honesta simples.

- Regra da Turquesa (respostas 2026-12-30): diagnostico
  dela confirma DOCTYPE = pagina de acordando do Render,
  rota da Casa responde JSON. Valores ajustados: 3
  tentativas, espera 5s e 15s entre elas, 120s por
  tentativa (teto sobe de 90 pra 120), so em HTML/5xx/
  rede, nunca 400/401, falha em portugues simples.
  Repetir igual em ate 10 min cai no cache de busca dela
  sem gastar cota de pesquisa (cerebro roda de novo).
  Esperas configuraveis por variavel so pra teste curto;
  valores reais 5/15/120 no codigo, provados em teste.

- Monitor 24/7 (2026-12-30): o UptimeRobot bate com HEAD,
  nao GET, e /health e / so aceitavam GET, entao o monitor
  acusava 404 com a casa de pe. Agora os dois aceitam HEAD
  igual GET: 200, mesmos cabecalhos, sem corpo, como manda
  o HTTP. GET nao mudou; porta protegida continua 401.
  Prova: `node testes/teste-monitor-head.js` — 5 provas
  locais (HEAD /health 200 sem corpo, HEAD / 200 sem corpo,
  GET /health igual, GET / com pagina, protegida 401),
  mais as antigas inteiras.

- PWA da casa (2026-12-30, pedido do pai): a casa vira app
  instalavel no Poco com a cara do Diamante Black que o pai
  mandou (personagem preto/azul neon com diamante na mao).
  Icones gerados da imagem dele sem deformar: icone-512.png
  e icone-192.png (any) e icone-maskable-512/192.png com a
  cara a 80% sobre fundo preto azulado pra mascara redonda
  nao cortar. manifest.webmanifest: nome e nome curto
  "Diamante Black", start_url /, display standalone, tema e
  fundo #020617. Tela so ganhou no head: link do manifest,
  theme-color, icones e registro do service worker; nada de
  comportamento mudou, chave salva continua. Server serve
  manifest, icones e sw.js em GET e HEAD (licao do monitor).
  Service worker rede primeiro e SEM cache nenhum: nao
  guarda pagina nem resposta e apaga cache que exista, pra
  o Poco nunca ficar preso em tela velha depois de deploy.
  Prova: `node testes/teste-pwa.js` — 14 provas locais
  (manifest, tamanhos reais dos icones, tela ligada, GET e
  HEAD 200, sw sem cache, health e chat intactos), mais as
  antigas inteiras. Instalar no Poco: abrir a casa no
  navegador, menu (tres pontinhos), "Instalar app" ou
  "Adicionar a tela inicial".
  Nota: o push daqui so aceita texto, entao os PNG tambem
  viajam em base64 em lib/icones-pwa.js e o server entrega
  o PNG de verdade nas rotas /icone-*.png, igual ao arquivo
  em public/. Com isso a prova do PWA fecha 15/15.

## Cara do Diamante Black no chat (2026-12-30)

Pedido do pai: a imagem da cara dele (a mesma do icone PWA
512) fica dentro dele. No chat, "Diamante Black, como vc e",
"manda uma foto sua", "cade sua foto", "mostra sua cara" ou
"manda a foto dele" devolve a foto dele com "Sou assim, pai"
e recado "cara do Diamante Black" na tela, pela rota
/cara-diamante-black.png (GET e HEAD). "Quem e voce" continua
conversa com o cerebro, foto do pai continua foto do pai do
armario e contagem de livros nao muda.

## Video comprimir e guardar (2026-12-30)

Pedido do pai: mandar video, ele comprimir, guardar e
devolver quando pedir, igual foto. O compressor mora em
arquivo proprio separado, lib/video.js (126 linhas), sem
misturar dentro de lib/arquivo.js (la so entrou o despacho
por tipo). Comprime de verdade com ffmpeg: binario do
ffmpeg-static baixado na instalacao (77 MB, instala em
cerca de 20s no build do Render free); sem ele, usa o
ffmpeg do sistema se existir. Saida mp4 640 de largura,
24 fps, 1 thread pra caber nos 512 MB, audio 64k; se ainda
passar de 10 MB, segunda passada 480 antes de desistir.
Enviar arquivo aceita mp4/webm/mov/m4v (tambem dentro de
ZIP) com titulo/etiquetas, em fatias como ja fazia, um
trabalho pesado por vez. Guarda no Mongo (colecao videos)
com ficha: titulo, etiquetas, nivel so-pai, tamanho
antes/depois e duracao; duplicado reconhecido pela
impressao do original, reenvio atualiza a ficha.
Portas novas com a mesma chave: GET /videos (fichas) e
GET/HEAD /video/:id (com Range pro player); sem chave 401.
Chat devolve pedindo do jeito do pai ("manda o video
do...", "cade o video...") com player na tela e recado
"video do armario"; nao rouba foto do pai, cara dele,
contagem nem conversa normal, e video que nao tem ele
fala honesto sem inventar.
Limites honestos ditos na tela: entrada ate 200 MB,
duracao ate 5 minutos, guardado ate 10 MB, Mongo gratis
512 MB no total. Passou disso, falha avisando simples,
sem corte escondido (o video nunca e cortado). Sem
variavel nova.
Prova local testes/teste-video.js 20/20 com video real
gerado na hora (12s 1280x720, 6.104.395 -> 379.394 bytes):
entrou comprimido, ficha, mp4 devolvido, Range 206, chat
pela frase do pai e por etiqueta, duplicado, nivel
familia nao puxa so-pai e ligacao so_pai pega, mp3 pula
avisando, mp4 falso falha honesto, foto do pai/cara/
contagem intactos, tela com player e limite. Antigas
inteiras verdes.

Revisao do video 2026-12-30 (arquivos trazidos pelo pai,
incorporados conferindo o diff inteiro, so as duas
melhorias, nada escondido):
- lib/video.js 126 -> 128 linhas: compressor limita
  largura E altura (force_original_aspect_ratio=decrease,
  force_divisible_by=2), video em pe tambem encolhe.
- lib/armario.js 576 -> 581 linhas: video guardado em
  binario puro no Mongo (campo dados), sem o peso extra
  do base64; leitura aceita binario novo (Binary .buffer)
  e base64 antigo; projecoes excluem dados tambem.
O que a revisao trocou, exatamente: a linha do scale no
video.js e, no armario.js, a gravacao dados_base64 virou
dados binario, as duas projecoes ganharam dados: 0 e a
leitura ganhou o caminho binario mantendo o base64.
Prova local testes/teste-video-revisao.js 10/10: video em
pe 720x1280 -> 360x640 (2.999.291 -> 150.203 bytes),
binario guardado e devolvido igual, Binary do Mongo lido,
video antigo em base64 continua lendo, ficha sem dados,
familia nao puxa so-pai. Antigas inteiras verdes. Sem
variavel nova.

Marcador de memoria do banco 2026-12-30 (revisao trazida
pelo pai, adaptada a decisao dele: aberto sem chave, SEM
titulos, so numeros, e compacto para nao encher a tela):
- lib/armario.js 581 -> 642 linhas: usoBanco() so leitura
  contando as colecoes (documentos, pedacos, imagens,
  videos, regras, conversas_chat) com quantidade/bytes/
  na_semana; no Mongo, usado = dataSize + indexSize do
  dbStats (o que o Atlas gratis conta); limite padrao
  512 MB (MONGODB_LIMITE_MB opcional, sem exigir cadastro).
  Ultimos com titulo so com incluirUltimos (chave admin).
- server.js 400 -> 405 linhas: GET /memoria sem chave
  devolve so numeros, nunca titulos; com chave admin
  inclui ultimos atras da chave.
- public/index.html 435 -> 458 linhas: marcador compacto
  (barra fina de 8px + uma linha de numeros e contagens),
  carrega sozinho ao abrir, sem botao e sem lista de
  titulos. Resto da tela igual, chave salva continua.
Diff dos 3 arquivos trazidos conferido inteiro: so o
marcador, nenhuma diferenca escondida. Adaptado da revisao:
a rota nao exige mais chave, a tela nao mostra ultimos
nem botao, e o usoBanco so busca titulos com admin.
Prova local testes/teste-marcador-memoria.js 13/13:
/memoria sem chave 200 so numeros, titulo so-pai conhecido
ausente da resposta aberta, porcento certo, ultimos so
com admin, tela compacta sem lista de titulos, outras
portas 401 sem chave. Antigas inteiras verdes. Sem
variavel nova obrigatoria.

## Tela limpa com grupos neon (2026-12-30, pedido do pai)

So visual/texto, nenhuma funcao muda:
- public/index.html 458 -> 481 linhas: comentarios longos
  sairam (subtitulo, exemplos de livros no chat, limite
  longo do video, historico longo). Enviar arquivo fica
  so com "PDF TXT ZIP videos ate 5 minutos, imagens so".
  Chat fica so "Chat — converse com Diamante Black".
- Cada ferramenta no seu grupo com borda neon azul
  florescente: Chave, Memoria, Alimentar texto, Buscar,
  Enviar arquivo, Chat, Historico, Resultado (8 grupos).
- Nenhum id, funcao, porta ou comportamento mudou.
- Assercoes ajustadas por ordem do pai: teste-pwa confere
  o titulo novo do chat; teste-video confere o comentario
  curto e a ausencia do limite longo na tela.
Prova local testes/teste-tela-grupos.js 17/17 e todas as
19 suites antigas verdes. Sem variavel nova.

## Entrada com chave (2026-12-30, pedido do pai)

Igual a Turquesa: a tela abre no cartao de entrada
("Diamante Black", texto curto, campo de senha, Entrar)
e o painel de grupos neon fica escondido ate entrar.
- Porta nova POST /entrar: confere a chave no servidor
  contra as variaveis que ja existem no Render
  (ONIX_ADMIN_KEY e DIAMANTE_BLACK_KEY, a chave do
  Diamante Black que o pai usa), comparacao segura com
  hash + timingSafeEqual, responde so ok/erro simples,
  sem devolver segredo. Sem chave configurada: erro
  honesto simples. Sem variavel nova obrigatoria.
- A chave do Diamante Black tambem vale nas portas do
  painel (ehAdmin aceita as duas variaveis), pra ele
  entrar e usar tudo com a mesma chave.
- Entrou: painel inteiro como estava, chave salva no
  aparelho (localStorage) pra nao digitar toda vez.
  Salva valida entra direto conferindo no servidor;
  salva que nao vale mais volta pra entrada sem apagar
  o resto. Botao discreto Sair (e Apagar chave salva)
  volta pra entrada.
- /memoria continua aberto so numeros, health aberto,
  outras portas 401 sem chave. Nenhum id/funcao quebrou.
- Assercao ajustada: teste-tela-grupos conta 9 grupos
  (entrada + 8 ferramentas).
Prova local testes/teste-entrada-chave.js 15/15 com
chave de teste inventada so no teste, e todas as
suites antigas verdes.

## Marcador atualiza sozinho (2026-12-30, pedido do pai)

Depois de enviar arquivo, o marcador ficou preso na
contagem antiga no Poco do pai; so atualizava recarregando
a tela na mao. Conserto so na tela, so acrescentando:
- Depois de cada acao que muda o banco — enviar arquivo
  com sucesso, alimentar texto, limpar historico e
  conversa no chat (historico muda) — a tela chama a
  mesma funcao do marcador (verMemoria) pra contar de
  novo sozinho, sem recarregar a pagina.
- Atualizacao silenciosa: se a contagem falhar, o
  marcador fica com o numero anterior, sem erro feio e
  sem quebrar a acao principal. A chamada normal (abrir
  a tela, entrar) continua avisando a falha honesta.
- Nada mudou em id, funcao, porta ou comportamento alem
  disso. Sem variavel nova.
Prova local testes/teste-marcador-atualiza.js 10/10
(inclui rodar a funcao da tela com a rede falhando e o
numero anterior ficando) e todas as suites antigas verdes.

## Guardar foto/video pelo chat (2026-12-30, pedido do pai)

Igual aqui na conversa com o Onix: no chat da casa, ele
manda imagem ou video curto junto da mensagem e, pedindo
do jeito dele ("guarda essa foto", "salva esse video ai"),
o Diamante Black guarda no armario de verdade e confirma
na resposta com o titulo.
- Foto pedindo pra guardar: guarda comprimida como no
  enviar arquivo (sharp, largura 1200), nivel so-pai,
  etiquetas foto+chat, titulo tirado do pedido ("com nome
  X") ou nome simples com data/hora. Ele ainda ve a foto
  e responde pelo caminho de sempre.
- Foto sem pedir: continua so pra ele ver e responder,
  nao entra no Mongo.
- Anexo do chat aceita video curto (rotulo curto: "Foto
  ou video pra ele ver"). Video sobe em fatias pra espera
  (disco temporario) e guarda pelo compressor
  lib/video.js, mesmos tetos do enviar arquivo: ate
  5 minutos, entrada ate 200 MB, guardado ate 10 MB.
  Guardado, devolve o player na resposta.
- Video sem pedir: ele reconhece honesto (nome e tamanho,
  sem fingir que assistiu inteiro), nao guarda, e o video
  fica pendente 30 minutos na espera; um "guarda" na
  mensagem seguinte guarda de verdade.
- Teto estourado ou falha: recado simples e honesto, sem
  fingir que guardou. Historico so com a marca
  [foto]/[video], sem midia repetida nele. Marcador
  atualiza depois de guardar pelo chat. Sem variavel nova.
Prova local testes/teste-guardar-chat.js 12/12 (foto e
video reais gerados local) e todas as suites antigas
verdes. Assercao ajustada, dita exatamente:
teste-marcador-atualiza exigia exatamente 4 chamadas
silenciosas do marcador; a nova versao do enviarChat
tambem atualiza (5), entao a prova agora exige pelo
menos as 4 acoes de sempre.

## WhatsApp - Diamante Black (2026-12-30, ordem do pai)

Painel de pareamento igual o Diamante Bot da Esmeralda,
com o nome do Diamante Black, a marca do pai: e ele quem
responde na conversa. Grupo novo na tela atras da entrada
com chave: numero do bot (outro celular do pai), numero
do dono, botao Gerar QR code, QR na tela pra escanear,
status simples e Desparear discreto. Portas /whatsapp/*
so admin (401 sem chave); QR nunca publico.
- Motor aberto e gratis em arquivo proprio
  lib/whatsapp.js: @whiskeysockets/baileys 7.3.1 +
  qrcode 1.5.4. Sem cadastro, sem cartao, sem variavel
  nova obrigatoria. Nome de exibicao do pareamento:
  Diamante Black.
- Sessao guardada no MongoDB do Onix (colecao
  whatsapp_sessao) e numeros na whatsapp_config, nunca
  em codigo, log ou chat. Sobrevive a reinicio do Render
  e retoma sozinho se ja pareado.
- Reconhecimento pelo numero: bateu com o dono = pai/
  mestre (so_pai), nao bateu = usuario comum. Primeira
  fase: so responde no privado do dono, pelo chat que ja
  existe; grupo e comum so contam, sem guardar conversa
  alheia. Fase seguinte so com o "pode" do pai.
- Jeito do Diamante Bot do pai (4 meses no WhatsApp sem
  bloquear, feito certo): numero separado do bot, so
  responde quem chama (nada de spam nem mensagem em
  massa), ritmo humano com espera de 1,5 a 4s antes de
  responder, um trabalho por vez em fila serial, sem
  flood. Aviso curto no painel: risco de bloqueio existe.
Prova local testes/teste-whatsapp.js 16/16 com motor
falso (nunca pareia numero real) e todas as suites
antigas verdes. Assercoes ajustadas, ditas exatamente:
teste-entrada-chave e teste-tela-grupos contavam 9
grupos na tela; com o grupo WhatsApp sao 10.

## WhatsApp conferido pelo mapa da Esmeralda (2026-12-30)

Mapa dela lido inteiro e motor conferido antes do pai
parear, so acrescentando:
- Baileys na versao estavel fixa exata 7.2.2, a provada
  no Diamante Bot (a nossa era 7.3.1 com ^, sem prova de
  pareamento; sem sessao ainda, alinhar na provada).
  qrcode 1.5.4 tambem fixo exato.
- Versao do WhatsApp Web anunciada: busca a mais nova ao
  conectar e guarda reserva na configuracao; busca
  falhou, usa a reserva. Versao velha = erro 405 em loop.
- Queda 515 pos-pareamento = reinicio normal, reconecta
  sozinho; despareio de verdade limpa credenciais e o
  painel mostra desconectado com aviso simples; QR
  regenera sozinho (~20s) e o painel atualiza; loop 408
  no QR avisa pra desconfiar da biblioteca, nao do pai.
- LID do Baileys 7: dono reconhecido tambem por LID
  quando o motor entrega o par LID<->numero (campo alt
  ou evento), mapa guardado na configuracao; LID sozinho
  sem par nao vira dono. Confirmar com print no teste.
- ACK de status desligado (padrao novo, sem ACK_STATUS):
  status nem le nem confirma.
- Espera humana 1,5 a 4s antes da primeira resposta e
  6s entre mensagens seguidas em sequencia, um trabalho
  por vez, so responde quem chama.
- Grupo/comum continua sem responder nesta fase; privado
  so do pai. Numero do dono editavel no painel (nada de
  numero duro no codigo).
Prova testes/teste-whatsapp.js 26/26 com motor falso e
todas as suites antigas verdes.

## Abas de verdade + terminal WhatsApp (2026-12-30)

Ordem do pai, so acrescentando, nenhuma funcao/id/porta
apagada (10 grupos continuam os mesmos):
- Barra de abas limpa neon no topo do painel, depois da
  entrada com chave: Chat, Alimentar, Arquivo, Buscar,
  Memoria, Historico, WhatsApp, Chave. Tocar mostra so
  aquela gaveta, aba ativa marcada neon, abre no Chat.
  Marcador de memoria continua sempre visivel e
  atualizando; Resultado aparece nas abas Alimentar,
  Buscar, Arquivo e Memoria.
- Aba WhatsApp imitando o BotMaster da Esmeralda, sem
  copiar numero de print: terminal de logs com hora em
  portugues simples (gerando QR, esperando escanear,
  conectado, caiu/reconectando, mensagem do dono
  recebida/respondida, erro simples), botao Limpar,
  atualiza sozinho, so atras da chave admin. Log nunca
  guarda conteudo de mensagem, numero inteiro, QR,
  sessao nem segredo; teto das ultimas 100 linhas em
  memoria, sem encher o Mongo.
- Pairing Code como alternativa ao QR: codigo mostrado
  so admin, expira em 3 minutos, digita no outro celular
  em Aparelhos conectados. Cartoes simples: estado,
  tempo online desde a ultima conexao e reconexoes.
Provas testes/teste-abas.js 38/38 e teste-whatsapp.js
33/33, todas as suites antigas verdes.

## Nono digito + DDI 55 no WhatsApp (2026-12-30)

Correcao do pai ao parear: a Meta mostra um 9 a mais na
frente do numero. Reconhecimento do dono e numero do bot
aceitam o mesmo celular nas duas formas (55+DDD+9XXXXXXXX
e 55+DDD+XXXXXXXX), digitado com ou sem 55, com ou sem o
9, com espacos/parenteses/traco. Salva e exibe na forma
completa 55+DDD+numero; pairing code usa a forma completa.
Fixo nao ganha 9 e numero diferente de verdade continua
diferente. Log segue sem numero inteiro.
Prova testes/teste-whatsapp.js 41/41, suites antigas verdes.

## Velocidade no WhatsApp (2026-12-30)
- Caminho rapido so pro WhatsApp (`responderWhatsAppRapido`):
  busca no armario e historico em paralelo, contexto enxuto
  (3 trechos de 600), historico das 4 ultimas trocas
  cortadas, registro da troca em segundo plano.
- Saudacao/identidade nao varrem o armario; contagem, foto,
  cara, video e guardar seguem pelo caminho completo.
- Terminal de logs mostra tempos por etapa (busca, cerebro,
  total), sem conteudo nem numero. Espera humana 1,5-4s e
  fila serial ficam (protecao anti-bloqueio).
- Log de toda chegada (privado/grupo, dono/comum, tipo),
  repetida ignorada, status ignorado sem ACK e resposta
  honesta curta pra midia sem texto no privado do dono.

## Midia no WhatsApp (2026-12-30)
- Cara dele, foto e video do armario vao anexados de
  verdade no WhatsApp, com legenda curta; nunca "ta ai
  embaixo" sem anexar. Nao achou: avisa honesto.
- Mensagem citada entra como contexto da pergunta.
- Log registra midia enviada (tipo), sem conteudo/numero.
- Grupo continua desligado nesta fase.
- Contexto de canal no WhatsApp: privado do dono vai
  identificado pro cerebro (quem fala e o pai, dono e
  mestre, sem numero), mesmo falando em terceira pessoa.
- Midia so quando pedida (manda/cade/mostra foto, imagem
  ou video); falar de pai/amor nao dispara foto, e citado
  e contexto, nao gatilho. Legenda de foto/video do
  armario limpa, sem titulo cortado.

## Legenda com alma (2026-12-30)
- Ordem do pai: tirar "achei no armario" das legendas de
  foto/video (WhatsApp e chat). Nada de frase programada.
- Ao achar midia pedida, a legenda vem da personalidade/
  alma dele via cerebro da Casa (contexto curto: tipo,
  titulo/etiquetas internos, quem pediu e o pai), variando
  do jeito dele. Teto curto (10s, uma tentativa): legenda
  nao segura a midia.
- Cerebro falhou/demorou/falou de armario: fallback minimo
  honesto ("Sou eu, pai" / "Ta ai, pai"), sem titulo
  cortado nem nivel interno. Grupo continua desligado.

## Historico pedido + casca de banana (2026-12-30)
- Prova real: pai pediu no WhatsApp "Mim manda oq vc tem
  no seu historico ai !" e nao veio resposta, com a casa
  reiniciando no deploy (online ha 37s no print).
- Pedido de historico do jeito dele tem caminho proprio,
  sem depender do cerebro: resumo curto das ultimas
  trocas guardadas (quantas tem, assuntos), so no nivel
  so-pai/privado do dono, sem numero nem texto cru
  gigante. Vazio: honesto.
- Texto do dono no privado nunca cai em "propria/
  protocolo ignorada": so eco da nossa propria resposta
  (id enviado por nos) e protocolo/sem texto sao
  ignorados sem loop, com motivo no log. Texto do pai
  pelo outro aparelho responde.
- Mensagem que chega na sincronizacao pos-reinicio
  (messaging-history.set/append) recente (10 min)
  responde pelo mesmo caminho; antiga nao vira flood.
- Contexto de canal agora chega de verdade no cerebro
  (server repassa o contexto pro caminho rapido).
- Grupo continua sem resposta nesta fase.

## Titulo e etiquetas automaticos (2026-12-30)
- Ordem do pai: na aba Arquivo, titulo e etiquetas
  preenchem sozinhos ao escolher o arquivo, igual a
  Casa da Turquesa. Antes ele digitava tudo na mao.
- Titulo vem do nome do arquivo limpo: sem extensao,
  hifens/underlines viram espaco, codigo estranho do
  fim (ex.: _134_ljfw) e numero da frente saem.
- Etiquetas sugeridas pelo tipo e pelo nome: pdf vira
  livro,documento; imagem vira imagem; video vira
  video; txt/md vira texto; zip vira arquivo; mais ate
  duas palavras do nome.
- Tudo editavel antes de enviar, nunca trava. O que o
  pai digitou na mao nunca e sobrescrito; trocar de
  arquivo atualiza so o que estava automatico.
- Varios arquivos: titulo do primeiro mais contagem
  honesta dos outros.

## Contagem 3+2 e upload honesto (2026-12-30)

- Contagem mostra total + quantos de cada armario, com
  nomes e origem certa; "Da Turquesa sao quantos" tambem
  e contagem deterministica, sem cerebro inventar origem.
- Livro PDF/etiqueta livro nunca some: ficha da Casa sem
  formato conta por pedacos/caracteres, dedup so por
  titulo exato, inventario da Casa junta os niveis que o
  pai alcanca. Um lado sem responder avisa honesto.
- Upload: "desenha-me" nao e segredo (trava so palavra
  inteira/contexto); erro de guardar vira falha honesta,
  nunca verde falso; sucesso so depois de conferir
  documento + pedacos gravados e contaveis no banco.

## Marcador livro x documento + limpar campo (2026-12-30)

- Pedido do pai com print: tabela de emojis nao marca
  como livro. Marcador mostra 📚 so livro de verdade
  (PDF/EPUB ou etiqueta livro) e 📄 documentos no
  total; tabela/teste ficam em documento, sem icone
  de livro. /memoria ganha "livros", so numero.
- Campo do Arquivo limpa sozinho depois de enviar com
  sucesso (titulo, etiquetas e arquivo escolhido);
  na falha mantem pra tentar de novo. Verde continua.
- Mesmo furo do "desenha-me" fechado no alimentar
  texto: trava de segredo so palavra com contexto.

## Contagem organizada (2026-12-30)

- Pai reclamou da resposta "batalhada": 8 livros
  corridos numa linha so. Agora a contagem (chat e
  WhatsApp, mesmo caminho) vem organizada: titulo
  com total e emoji, um livro por linha numerado,
  separado por armario (🏠 aqui, 💎 Turquesa) com
  linha em branco entre as secoes.
- "Tudo Sobre o Oficial e Os Projetos" e documento
  de regras/projetos: nunca conta como livro, mesmo
  PDF ou etiqueta livro, na contagem e no marcador.
- Nome limpo na exibicao: "Pr Ncipe"/"Exup Ry"
  quebrados voltam "Principe"/"Exupery" com acento;
  o guardado no banco nao muda.
- Prova com a lista real do pai: 7 no total, aqui 4
  (Crime, Pequeno Principe, Sonho de Uma Noite de
  Verao, Dom Quixote), Turquesa 3 (Odisseia, Orgulho
  e Preconceito, Dracula).

## Pergunta de genero (2026-12-30)

- Pai perguntou no WhatsApp "Qual livro de comedia
  vc tem ai?" e o cerebro respondeu que nao tinha
  nenhum com esse rotulo, dizendo que Sonho de Uma
  Noite de Verao "tem suas comedias, mas e peca".
  Sonho E comedia: genero nao depende mais do
  cerebro inventar rotulo.
- Pergunta de genero do jeito do pai (comedia,
  terror, drama, romance, aventura, fantasia,
  fabula, suspense, misterio etc.) tem caminho
  proprio no chat e no WhatsApp: inventario
  conjunto dos dois armarios + genero conhecido
  dos livros (Sonho=comedia/fantasia,
  Dracula=terror, Crime=drama, Orgulho=romance,
  Odisseia=aventura, Dom Quixote=comedia/aventura,
  Pequeno Principe=fabula) + etiqueta de genero
  quando houver.
- Resposta organizada: um livro por linha,
  numerado, separado por armario (🏠 aqui,
  💎 Turquesa), genero entre parenteses. Sem
  livro do genero: honesto, listando o que tem
  por genero, sem inventar. Turquesa sem
  responder: avisa e conta so o armario daqui.
- Prova com a pergunta real do pai:
  testes/teste-genero-livro.js, 7/7.

## Bibliotecario oficial (2026-12-30)

- O organizador dos armarios mora DENTRO desta casa
  que ja existe no Render: nada de projeto novo,
  e-mail novo nem variavel nova.
- Arquivo proprio separado: lib/bibliotecario.js,
  cuidando so de organizar os armarios: inventario
  conjunto (aqui + Turquesa), contagem, genero,
  origem certa e formato organizado um por linha.
- Chat e WhatsApp chamam o bibliotecario; conversa,
  alma, midia, legenda e historico continuam nos
  arquivos deles. Codigo antigo do chat nao foi
  apagado: delegacao acrescentada no fim dele.
- Usa so as variaveis que ja existem
  (CASA_TURQUESA_URL e DIAMANTE_BLACK_KEY).
- Prova: testes/teste-bibliotecario.js, 5/5, e
  todas as suites antigas verdes.

## Conteudo de livro de verdade (2026-12-30)

Reclamacao do pai: "nao pega nada que pedir la, nem a
primeira pagina". Causa provada com os PDFs reais: a
busca antiga pontuava palavra do titulo igual pra todo
pedaco e palavra generica ("final", "primeira",
"manda") mandava no resultado. Agora o bibliotecario
(lib/bibliotecario.js) identifica o livro pedido
(titulo/autor/personagem), entende a intencao
(primeira pagina/comeco = pedacos de ordem menor;
final = ordem maior; resumo = comeco+meio+fim;
trecho/personagem/tema = frequencia no texto) e leva
os trechos certos no contexto_onix pro cerebro, no
chat e no WhatsApp, com instrucao de responder usando
eles. Cerebro falhou: fallback organizado com os
trechos. Livro so na Turquesa: chama a Casa sem fingir
trecho daqui; livro conhecido fora do inventario nunca
busca em outro livro. Prova local com a casa de
verdade subindo aqui e os PDFs reais do pai (Pequeno
Principe, Dom Quixote, Sonho, Crime): primeira pagina,
final, Raskolnikov, Sancho, raposa, genero e contagem
respondendo do pedaco gravado. Novo
testes/teste-conteudo-livro.js (11/11); 37 suites
verdes. Grupo continua desligado.

## Ponte RAG + bibliotecario Gemini (2026-12-30)

- PDF novo guarda cada pedaco com numero de pagina;
  ficha guarda total_paginas e paginas_marcadas.
  Reenvio do mesmo PDF antigo regrava os pedacos com
  pagina, sem duplicar o livro.
- Pedido de pagina/trecho/pagina toda do jeito do pai
  entrega o pedaco certo do Mongo com nome do livro,
  sem cerebro chutar; pagina inexistente responde
  honesto com o total; livro antigo sem marca avisa e
  pede reenvio pela aba Arquivo.
- Pergunta de conteudo leva 5 pedacos de ate 2000
  letras pro cerebro, tambem no WhatsApp privado, com
  instrucao de responder usando os trechos sem inventar.
- Bibliotecario Gemini le so a variavel GEMINI_API_KEY
  do Render (nunca valor em codigo/chat). Porta admin
  GET /bibliotecario/teste chama a Gemini de verdade e
  responde ok/erro simples; sem variavel, "sem chave";
  sem chave admin, 401.
- Prova com PDFs reais do pai: teste-ponte-rag-pagina
  15/15 (pagina 5 e 50 certas, 250/87 honesto, pagina
  toda, qualquer livro pagina 5, raposa, antigo sem
  marca, reenvio, Gemini sem variavel).

## Duas Gemini + desenha + codigo solto (2026-12-30)

- Bibliotecaria le DUAS chaves do Render: primeira
  GEMINI_API_KEY ou GEMINI_API_KEY_1 (o pai ja colocou
  as duas vindas da Turquesa, nomes "1 2", sem precisar
  renomear), segunda GEMINI_API_KEY_2 de reserva: se a
  primeira faltar, falhar ou limitar, a segunda entra.
- Porta admin GET /bibliotecario/teste testa as DUAS
  separadamente e responde ok/erro de cada uma em
  portugues simples, com o nome da variavel achada;
  valor de chave nunca aparece.
- Trava velha do chat consertada: "me desenha um
  carneiro" nao e mais barrado como segredo (a trava
  /senha/ casava dentro de deSENHA); segredo so palavra
  inteira com contexto de valor, igual ao upload.
  Redacao do historico idem.
- Codigo solto entra no enviar arquivo: .js/.html e
  afins de texto guardam em pedacos igual livro, tambem
  dentro de ZIP, com etiqueta automatica "codigo".
  Variavel e nome de campo passam; segredo cravado no
  codigo (valor entre aspas, banco com senha, chave com
  cara de chave) continua barrado honesto.
- Prova nova testes/teste-duas-gemini-codigo.js 12/12
  (chaves falsas locais); 39 suites verdes no total.

## Botao testar as duas Gemini (2026-12-30)

- Aba Chave ganhou o botao "Testar as duas Gemini":
  chama GET /bibliotecario/teste com a chave ja salva
  no aparelho e mostra primeira/segunda ok ou erro,
  organizado em portugues simples, sem valor de chave.
- Prova nova testes/teste-botao-gemini.js.
- Casa testa as duas Gemini sozinha ao subir, uma vez
  so, e o /health mostra so gemini: [ok/erro, ok/erro]
  (ou testando/sem_chave), sem valor, sem nome de
  variavel e sem conteudo: o Onix le e reporta sem o
  pai tocar em nada. Botao continua pra retestar.
- Prova nova testes/teste-gemini-ao-subir.js.

## Comparacao com codigo do irmao (2026-12-30)

- Veio dele: codigo nao conta como livro; extensoes
  .jsx/.tsx/.kt/.go/.rs no enviar arquivo; descricao
  de imagem/video entra na busca; rota
  GET /arquivo/baixar/:id entrega o arquivo inteiro
  montado dos pedacos, respeitando nivel, 401 sem chave.
- Nao veio: biblioteca/organizar da Gemini e descricao
  automatica dependem do lib/rag.js dele, que nao veio
  no pacote; sem ele seria simular. Fica pra quando o
  arquivo chegar e o pai decidir sobre o aviso do
  Google gratis.
- Ficou nosso: duas Gemini com reserva e teste das
  duas, botao na aba Chave, teste automatico ao subir
  com estado no /health, desenha livre, codigo solto
  com trava de segredo cravado.
- Prova nova testes/teste-comparacao-irmao.js.

## RAG do irmao + trava "senha e" (2026-12-30)

- Comparacao das 3 versoes: GitHub 879273d (base),
  pacote anterior do irmao (base antiga, dependia do
  lib/rag.js que nao veio) e pacote novo sobre 879273d
  (rag.js 328 linhas + acrescimos em chat/server/index,
  armario igual ao que ja tinhamos incorporado).
- Entrou do pacote novo, sem sobrescrever o local:
  lib/rag.js (vetor de sentido nos pedacos, descricao
  automatica de foto/video, busca por sentido com
  resposta da Gemini bibliotecaria usando so os
  trechos, entregar arquivo/codigo inteiro no chat e
  no WhatsApp), rotas admin GET /biblioteca/status e
  POST /biblioteca/organizar, organizacao sozinha a
  cada 30s, tela com Biblioteca da Gemini e botao
  Baixar arquivo inteiro. Rota /arquivo/baixar/:id
  ficou a nossa, ja existente, sem duplicar.
- bibliotecario.js nao veio no pacote novo; o nosso
  (duas Gemini GEMINI_API_KEY_1/_2 com reserva) fica,
  e o rag le qualquer variavel GEMINI...KEY do Render.
- AVISO: no plano gratis o Google pode usar o que for
  enviado. O rag manda pedacos e midia do armario,
  inclusive nivel so_pai, pra Gemini. Pedaco com
  segredo de verdade nao sai.
- Furo fechado: "minha senha e abc123" (exemplo falso)
  passava sem dois pontos. Trava agora barra senha/
  token/chave "e" valor com numero, em chat, arquivo,
  armario, historico (redige o valor inteiro) e rag,
  sem voltar a barrar "desenha-me um carneiro".
- Prova nova testes/teste-rag-irmao-senha.js 16/16
  (Gemini falsa); 43 suites verdes no total.
- NAO publicado: pai pediu comparacao primeiro e nao
  aceitou cartao nesta etapa. Aguardando o "pode".

## Diagnostico das duas Gemini (2026-12-30)
Pai trocou as chaves e o teste deu erro nas duas sem dizer o motivo.
Agora /health mostra gemini_diagnostico com codigo HTTP e motivo curto
de cada chave, e o botao mostra o mesmo (nunca valor de chave). Chave
colada com espaco/aspas no Render e limpa antes de usar; se o modelo
der 404, tenta gemini-2.5-flash e gemini-2.5-flash-lite de reserva.

## Varredura + cotas + pagina conferida (2026-12-30)
Ordem do pai: "Bote uma varredura, um botao para as
Gemini varrer e mostre as cotas delas".
- Botao "Varrer biblioteca" no bloco Biblioteca: rota
  admin POST /biblioteca/varrer, lotes com teto (10
  lotes de 20 pedacos + 4 midias por toque), um por
  vez, sem duplicar vetor/descricao ja feita; tela
  acompanha pelo /biblioteca/status e mostra prontos,
  faltam e resultado organizado.
- Cotas honestas: a API gratis do Google nao entrega
  cota restante (dito na tela). Mostra estado/codigo/
  modelo de cada chave, chamadas que nossa casa fez
  hoje por chave (contador nosso no Mongo, colecao
  gemini_uso, por dia America/Bahia), erros e ultimo
  429 com hora. Teste ao subir tambem conta.
- Pagina conferida: pedido pagina 5 devolveu imagem
  da pagina 1543 com legenda inventada (prova do pai).
  Imagem so volta com numero marcado igual ao pedido;
  legenda da alma nunca afirma pagina numerada;
  resultado com pagina nao conferida perde a imagem e
  responde honesto pedindo reenvio do PDF.
- Linhas: server 566->589, rag 334->565, chat
  2680->2756, armario 811->832, tela 986->1039,
  teste novo 154 linhas. Prova nova 16/16 (Gemini
  falsa); 45 suites verdes no total.
- Detalhe do pai na mesma etapa: tela mostra
  quantidade de arquivos la dentro por linha, progresso
  ao vivo (varrendo agora, quanto ja varreu, finalizou)
  atualizando sozinha a cada 2s, progresso persistido
  no Mongo (biblioteca_varredura) sobrevivendo a
  reinicio; ja varrido fica salvo (vetor/descricao) e
  proxima varredura so pega novo/faltante. rag
  565->653, tela 1039->1043, teste 154->162 linhas,
  prova 19/19, 45 suites verdes.

## Varredura em segundo plano + contagem ao vivo (2026-12-30)
Ordem do pai depois do print 640 de 1841: "Nem saiu
do lugar, outra demora, coloca pra processar em
segundo plano" + tela contando em tempo real.
- Fila de fundo (lib/rag.js): liga sozinha ao subir
  se ha faltante, botao/organizar ligam a mesma fila,
  relogio de 30s so religa se conteudo novo entrou.
  Lote atras de lote (20 pedacos / 1 midia) ate acabar,
  sem teto por toque; pausa de 2s entre lotes cedendo
  a vez pro chat/WhatsApp; um lote pesado por vez.
- 429: gemini() ja tenta a segunda chave; se as duas
  limitam, pausa crescente (5, 10, 15 min) e retoma
  sozinha. Progresso salvo no Mongo a cada lote
  (biblioteca_varredura); ja varrido nao revarre.
- Estado na tela por linha: varrendo / pausado por
  limite (com hora de retomar) / pausado por erro /
  finalizado, com arquivos, prontos/faltam e cotas.
- Contagem ao vivo: tela busca /biblioteca/status a
  cada 2s sempre que ha varredura andando, inclusive
  ao abrir a tela/aba Arquivo no meio; sem teto de
  3 minutos. Rota e fetch com cache no-store; numero
  contado fresco no Mongo a cada leitura; linha
  "Atualizado as HH:MM:SS (contando ao vivo)".
- Linhas: rag 653->820, server 589->597, tela
  1043->1085, teste novo teste-varredura-fundo.js
  com 151 linhas.
  Prova nova 15/15 (fundo sem novo toque, 429 pausa e
  retoma, duas leituras com numero subindo, status
  sem cache); suites antigas verdes.
- Conserto na mesma noite (print do pai): atualizar a
  pagina fazia o andamento sumir ("Toque para ver") e
  voltava pra aba Chat. Agora status da biblioteca
  carrega sozinho ao abrir com chave salva (numeros,
  cotas, andamento, contando ao vivo se varrendo);
  "sem chave" so sem chave salva. Aba atual salva no
  aparelho (localStorage aba-casa-onix) e restaurada
  ao carregar. Tela 1085->1099, teste 151->159
  linhas, prova 17/17.

## Painel neon Biblioteca + marcador (2026-12-30)
Ordem do pai com imagem de referencia: bloco simples
era feio; painel novo estilo robo indexador, limpo.
- Biblioteca: cara dele pequena, estado grande
  (Trabalhando/Pausado/Finalizado), barra verde com
  % real, cartoes arquivos/imagens/video/Gemini ok,
  retomada automatica e ultima atualizacao.
- Detalhe tecnico (modelo, chamadas, erros, 429)
  escondido num "detalhes" fechado: nao enche os
  olhos do pai, abre so se ele quiser.
- Marcador de memoria no mesmo visual: barra de uso
  e cartoes livros/documentos/pedacos/imagens/
  videos/conversas, dados reais do /memoria.
- So CSS/HTML leve, sem imagem pesada; ids, botoes,
  polling de 2s e aba persistente intactos.
- Linhas: tela 1099->1206, teste novo
  teste-painel-neon.js com 60 linhas, prova 13/13.

## Espera do 429 = 1 minuto (2026-12-30)
Pedido do pai: baixar a espera depois do limite da
Gemini. lib/rag.js: pausaAte e fila de fundo agora
60 * 1000 (antes 5 min, crescente ate 15); texto
"pausa de 1 minuto". Se o limite for do dia, 1 min
nao resolve e junta mais erros 429 — aviso dado.
Teste novo teste-espera-429-um-minuto.js.

## Página de livro antigo + tempo certo (2026-12-30, noite)

Livro antigo sem página marcada não responde mais programado
nem pede reenvio: as páginas foram guardadas juntadas com
separador, na ordem; juntando os pedaços e cortando no
separador, a página volta exata do guardado (provado nos
PDFs reais: Pequeno Príncipe pág. 5 = jibóias, Dom Quixote
pág. 5 = Quijana). Tempo certo: primeiro a bibliotecária
acha, depois o RAG entrega, por último o Diamante Black
responde — busca esperada em fila (await), nunca junto com
o cérebro, no chat e no WhatsApp.

## Página inteira, sem limite (2026-12-30, noite)

Página 5 do Pequeno Príncipe veio cortada em 900 letras
(a página tem 1.166). Limite tirado: pediu página,
entrega a página INTEIRA, sem cortar nem resumir, no
chat e no WhatsApp; só corta se ele pedir N linhas.
Texto grande no WhatsApp vai em mensagens numeradas
seguidas (1/N, 2/N...), sem perder letra. Fallback de
trechos também sem corte de 900.
Teste: teste-pagina-inteira-sem-limite.js (PDF real).

Áudio no WhatsApp (2026-12-31): voz do dono no privado
(teto 5 min / 8 MB, um por vez na fila) é baixada e a
Gemini bibliotecária transcreve; o texto vai pro cérebro
responder. Grupo/comum continua sem resposta.
Teste: teste-audio-whatsapp.js.
Pacote Esmeralda 2026-12-31, etapa audio: ouvir de
verdade (tom/zoacao junto da pergunta, audio citado
tambem), !transcrever intacto; resposta grande em
partes de ~3.500 por secao/linha, 6s entre mensagens,
parte que falha nao trava as proximas.

Voz falada (2026-12-31): pediu voz ou mandou audio no
privado, responde tambem em nota de voz de verdade.
Gemini TTS gratis (gemini-2.5-flash-preview-tts) com as
chaves GEMINI_API_KEY_1/_2 do Render, PCM convertido pra
OGG/Opus com ffmpeg. Voz final masculina: o pai vai
trazer o material; troca em GEMINI_VOZ_NOME no Render
ou encaixa no lib/voz.js. Falhou: avisa honesto.
Teste: teste-voz-falada.js.
Voz final (2026-12-31): Antonio Brasil masculina natural
(Edge TTS da Cristal, lib/narracao.js sem express, rota
admin POST /api/narracao e GET /api/narracao/vozes).
WhatsApp: nota de voz com Antonio; Gemini TTS reserva.
