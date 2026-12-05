# Solução comentada

## Para onde vai a carga

A 800 requisições por segundo, 760 são lotes para indexar e 40 são buscas. As duas terminam no mesmo lugar: o índice Elasticsearch. Cada operação cai em um shard, e um shard tem 13 servidores que levam cerca de 20 ms por operação, então um shard atende cerca de 650 operações por segundo. O cartão padrão tem 2 shards: cerca de 1.300 por segundo.

Isso basta para um dia normal (800) e até para "Todo mundo busca ao mesmo tempo" (760 escritas + 240 buscas = 1.000). O teste oculto é o difícil. "Um deploy ruim inunda os logs" mantém as buscas em seis vezes a taxa habitual durante todo o teste e, a partir dos 20 s, por 40 s, triplica todo o tráfego: 2.280 escritas e 720 buscas por segundo, cerca de 3.000 operações no índice. Dois shards ficam para trás em cerca de 1.700 operações a cada segundo. O stream guarda os lotes com segurança, mas um lote esperando no stream é uma linha de log que ninguém consegue buscar, no momento em que todo mundo está buscando.

Então o índice é dimensionado para o pior minuto: 3.000 ÷ 650 ≈ 4,6 shards a 100% ocupados. Seis shards dão 3.900 por segundo, cerca de 77% ocupados no pico da enxurrada.

O pipeline na frente do índice também precisa acompanhar. Um stream entrega um lote por partição de cada vez, e um lote ocupa sua partição por cerca de 27 ms (o salto, os 5 ms do Indexer e a escrita). A 2.280 lotes por segundo, isso dá cerca de 60 lotes em andamento em média, e mais em rajadas. 128 partições, com um slot de Indexer para cada, deixam folga.

## O design de referência

Um AWS ALB envia os lotes para o Collector (2 instâncias Go) e as buscas para a Search API (2 instâncias Go). O Collector publica cada lote em um stream Kafka com 128 partições. Quatro instâncias de Celery Indexer, cada uma com 32 slots e tempo de serviço de 5 ms, consomem o stream e gravam em um cartão Elasticsearch, o Log index, com 6 shards. A Search API consulta o mesmo cartão.

Custa cerca de US$ 1.488 por mês: US$ 750 pelo Elasticsearch, US$ 280 pelos Indexers, US$ 153 pelo Kafka, US$ 140 cada pelo Collector e pela Search API, e US$ 25 pelo ALB. Um dia normal tem p95 de cerca de 72 ms (lotes medidos até serem indexados), com o índice cerca de 25% ocupado. "Todo mundo busca ao mesmo tempo" tem o mesmo p95, com o índice cerca de 31% ocupado.

"Um deploy ruim inunda os logs" tem p95 de cerca de 89 ms, sem erros e nada perdido. O índice nunca forma fila acumulada: todo lote pode ser buscado bem antes de um segundo depois de chegar, durante toda a enxurrada.

Propriedades alteradas em relação ao padrão:
- **Shards do Elasticsearch 6** (padrão 2). Os shards são de onde vem a vazão de indexação. Nos ajustes, 3 shards falharam no teste oculto com p95 de cerca de 38,9 s e 4 shards com cerca de 17,6 s; 5 passaram com cerca de 6,0 s, perto demais do limite de 10 s. Cada shard soma US$ 125 por mês.
- **Partições do Kafka 128** (padrão 6). As partições limitam quantos lotes estão sendo indexados ao mesmo tempo. Com 64, o índice tem espaço, mas o stream não o alimenta rápido o bastante: o p95 do teste oculto sobe para cerca de 7,7 s.
- **Indexers: 4 instâncias, Concorrência por instância 32, tempo de serviço 5 ms** (padrões 2, 8 e 100 ms). Processar um lote é rápido; a maior parte do tempo de um Indexer é gasta esperando o Elasticsearch, então 32 threads por instância cabem em uma máquina. 4 × 32 = 128 slots, um para cada partição.

Uma réplica não é a resposta aqui. Um segundo cartão Elasticsearch ligado com Replicar recebe buscas, mas toda escrita ainda vai para o primeiro cartão. Nos ajustes, 4 shards mais uma réplica de 4 shards passaram no teste oculto por pouco (um p95 de cerca de 9,7 s) e custaram cerca de US$ 1.738, mais que a referência.

## Por que a primeira tentativa quebra

A primeira tentativa óbvia é o mesmo pipeline com o Elasticsearch deixado nos 2 shards padrão. Custa cerca de US$ 988 por mês e passa nos dois testes visíveis: p95 de cerca de 75 ms em um dia normal, e cerca de 98 ms quando todo mundo busca, com o índice já cerca de 92% ocupado.

Quando o deploy ruim inunda os logs, 2 shards conseguem indexar cerca de 1.300 operações por segundo contra cerca de 3.000 chegando. A fila acumulada cresce em dezenas de milhares de lotes, e ainda está escoando quando a execução termina. O p95 chega a cerca de 76 segundos. As buscas também sofrem: ficam na fila atrás das escritas nos mesmos shards, a fila da Search API enche, e cerca de 3,1% de todas as requisições falham. O índice fica cerca de 98% ocupado. Nada se perde; o stream guarda cada lote. Mas para os engenheiros tentando entender o deploy ruim, os logs mais novos estão um minuto atrasados, e algumas das buscas deles falham.

A lição é esta: em um sistema de busca, a indexação e as consultas dividem os shards, e o minuto mais movimentado é também o que tem mais buscas. Dimensione os shards para as escritas desse minuto mais as buscas dele. Um stream protege os dados, não a atualidade deles.

## O que o simulador deixa de fora

Aqui cada busca vai para um shard. Uma busca de logs real pergunta a todos os shards e junta as respostas (scatter-gather), então mais shards fazem cada busca trabalhar mais; o simulador não cobra por isso. Shards de réplica do Elasticsearch dentro de um cartão não são simulados (a propriedade Réplicas não muda o resultado), e o intervalo de refresh que índices reais esperam antes de uma escrita poder ser buscada fica de fora. Retenção, volume de log em bytes e o tamanho do índice em disco não são medidos.

## Coisas para testar

- Volte os shards para 2 e execute "Todo mundo busca ao mesmo tempo". Observe quão ocupado fica o índice, depois imagine os logs triplicando.
- Reduza o stream para 64 partições e execute o teste oculto. O índice tem espaço de sobra; olhe a fila acumulada do stream no lugar.
- Tente 4 shards com uma réplica de 4 shards, e compare o custo e o p95 do teste oculto com 6 shards em um cartão.
