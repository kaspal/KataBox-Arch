# Solução comentada

## Para onde vai o tempo

A renderização tem 2.700 segundos-executor de trabalho em 1.000 células. Distribuído por igual entre 20 executores, isso dá cerca de 135 s, mais o overhead por tarefa (1.000 × 0,2 s ÷ 20 = 10 s). Mas não se distribui por igual. As células seguem as vias, e a célula da cidade mais densa tem cerca de 360 s de trabalho em uma única tarefa, mais do que toda a janela de 300 s. Uma tarefa roda em um executor, então nenhuma quantidade de nós consegue terminar essa célula a tempo: os outros executores terminam todo o resto e ficam esperando.

"Salting (dividir tarefas quentes)" muda a forma do trabalho. Em 16, cada uma das 10 maiores células (o 1% do topo) vira 16 pedaços iguais em executores diferentes: a cidade mais densa vira 16 pedaços de cerca de 22 s, e a duração da renderização volta a ficar perto do trabalho total dividido pelos executores.

Os tiles são outro problema. Um carregamento de tile que vai direto ao bucket espera o Object Storage: cerca de 50 ms na mediana, mais na cauda, e 300 ms a mais em um dia lento. Cada um dos 500 carregamentos por segundo paga isso. Uma CDN guarda a própria cópia de cada tile que já serviu, por até o seu TTL. A popularidade dos tiles é muito desigual, então a maioria dos carregamentos acerta um tile que a CDN já tem e nunca chega ao bucket. Só as falhas de cache pagam a latência do bucket, e, se ficarem bem abaixo de 5% dos carregamentos, o p95 nem as percebe.

## O design de referência

Um Client (500 requisições/s) chama uma CDN Amazon CloudFront com TTL de 600 s, ligada por HTTP a um cartão de Object Storage Amazon S3, o bucket de tiles. Um cartão de Batch Compute Apache Spark on Amazon EMR com 5 instâncias (20 executores) e "Salting (dividir tarefas quentes)" em 16 é ligado por Query ao mesmo bucket. Ele custa cerca de US$ 4.385 por mês: US$ 3.439 da CDN, US$ 875 dos cinco nós de Batch e US$ 72 do bucket.

"Uma renderização normal, com tráfego do mapa" termina a renderização em cerca de 150 s e serve os tiles com p95 de cerca de 14 ms. "O bucket de tiles está lento: cada leitura demora 300 ms a mais" mal afeta qualquer um dos dois: a CDN responde quase todos os carregamentos (p95 de cerca de 14 ms), e a renderização, cujas gravações também ficam mais lentas, termina em cerca de 173 s.

Por que essas props:

- **Salting em 16**: pedaços de cerca de 22 s mantêm qualquer pedaço longe de definir a duração do trabalho. Salting em 4 também passa (cerca de 199 s, e 237 s no dia lento), mas cada pedaço da cidade mais densa ainda tem cerca de 90 s.
- **5 nós, não os 4 padrão**: com salting, mais executores encurtam a renderização, sim. Quatro nós terminam em cerca de 187 s e em cerca de 216 s no dia lento; o quinto nó, US$ 175 por mês, compra cerca de 40 s de margem.
- **"Agrupar misses (proteção contra stampede)" ativado**: quando um tile popular expira, os carregamentos que falham nele no mesmo momento esperam uma única resposta do bucket em vez de todos chegarem a ele. os tiles mudam a cada renderização, então o enunciado permite uma cópia na CDN por no máximo um intervalo de renderização. Mais curto é pior aqui: com TTL de 300 s, mais carregamentos falham, e o teste do bucket lento chega a um p95 de cerca de 335 ms; com 60 s, cerca de 356 ms.

A CDN é a maior parte da conta: US$ 1 por milhão de carregamentos, mais US$ 0,085 por GB pelos tiles de 20 KB que envia, cerca de US$ 2.100 dos seus US$ 3.439. Ela vale a pena pela latência, e custa menos do que parece: sem ela, o bucket cobra cerca de US$ 2.817 por mês pelas mesmas leituras e seus bytes (US$ 0,09 por GB), em vez de cerca de US$ 72.

Não há desafio de custo para este problema.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum usa o cartão de Batch padrão (4 nós, 16 executores, sem salting) e deixa os apps lerem os tiles do bucket. Ela custa cerca de US$ 3.517 por mês, a maior parte com as leituras do bucket e os bytes que elas enviam.

"Uma renderização normal, com tráfego do mapa" já mostra o problema da renderização: só a célula mais densa precisa de cerca de 360 s em um executor, e a renderização ainda está rodando quando o teste termina, aos 330 s (um SLO violado pelo prazo). Os tiles vão bem em um dia normal: o p95 é de cerca de 135 ms, abaixo do alvo de 250 ms.

"O bucket de tiles está lento: cada leitura demora 300 ms a mais" quebra o mapa também: cada carregamento espera o bucket, e o p95 sobe para cerca de 434 ms.

Corrigir só uma das metades não basta:

- **Salting sem CDN.** 5 nós com salting em 16 e sem CDN passam na renderização normal (p95 de cerca de 135 ms), mas o bucket lento ainda leva o p95 a cerca de 434 ms.
- **Mais nós sem salting.** 10 nós ainda deixam a renderização atrasada: a célula mais densa continua com 360 s em um executor.
- **Execução especulativa.** Ela copia uma tarefa que roda muito mais do que a típica, mas a cópia tem os mesmos 360 s de trabalho: o design de referência com especulação no lugar de salting continua atrasado.

## O que o simulador deixa de fora

Uma renderização de tiles real lê dados de velocidade e a geometria das vias, desenha imagens e grava muitos arquivos por célula; aqui, uma tarefa é o seu tempo de trabalho e uma gravação. Aplicar salting a uma renderização real significa cortar uma célula densa em subcélulas (ou tiles) e costurar as bordas delas, o que custa trabalho extra que o simulador não cobra. O simulador divide exatamente as 1% maiores tarefas; um pipeline real precisa conhecer as áreas densas com antecedência, pela contagem de vias. A CDN aqui tem capacidade ilimitada e um único local; uma CDN real tem muitos pontos de borda, cada um com a própria cópia, e as falhas de cache são um pouco mais frequentes. Uma nova renderização não limpa a CDN: os tiles ficam com até o TTL de idade, e é por isso que o TTL é limitado. A popularidade dos tiles é fixa nos testes; na realidade, ela acompanha a hora do dia e as notícias.

## O que experimentar

- Coloque "Salting (dividir tarefas quentes)" em 1 na referência e rode o teste visível: a renderização atrasa, não importa quantos nós você adicione.
- Remova a CDN e ligue o Client direto ao bucket: o teste visível ainda passa, o oculto não.
- Baixe o TTL da CDN para 300 s e rode o teste oculto: veja o p95 subir junto com a taxa de falhas de cache.
