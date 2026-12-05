# Solução comentada

## Para onde vai a carga

Com 5.000 requisições/s, cerca de 4.750 são buscas e cerca de 250 são atualizações de anúncios. As buscas devolvem cerca de 8 KB cada, uns 38 MB/s de resultados. As 200.000 respostas juntas somam cerca de 1,6 GB, então cabem em um Cache Redis com os 2 GB padrão.

O Elasticsearch leva cerca de 20 ms por chamada, e uma consulta sempre cai no mesmo shard. Com Zipf 1,1, as consultas mais populares se amontoam em poucos shards, e o mais ocupado define o limite, não a média.

Cada atualização termina com uma passagem pelo stream: um Indexer gasta cerca de 10 ms nela e depois a escreve no Elasticsearch, cerca de 30 ms no total. Um stream mantém uma mensagem por partição em andamento de cada vez, então 6 partições movem cerca de 6 ÷ 0,03 s = 200 mudanças por segundo, menos que as 250 que chegam.

## O design de referência

Um Load Balancer (AWS ALB) envia as requisições para 8 instâncias Go da Search API, 512 vagas na concorrência padrão de 64. As buscas consultam primeiro um cache de consultas Redis com TTL de 30 s e, em caso de falha de cache, perguntam ao Elasticsearch, com 4 shards. As atualizações são escritas no PostgreSQL, que está conectado a um stream Kafka de 24 partições pela conexão de change data capture. 2 Indexers Celery, com tempo de serviço de 10 ms, consomem o stream e escrevem cada mudança no Elasticsearch. Isso custa cerca de US$ 1.662 por mês, com p95 de cerca de 50 ms.

"Uma reindexação no horário de pico" soma 30 ms a cada chamada ao Elasticsearch a partir dos 15 segundos, por 30 segundos, e permite um p95 de 400 ms. Só as falhas de cache ficam mais lentas: o p95 sobe para cerca de 143 ms. Cada mudança agora leva cerca de 60 ms; 24 partições ainda permitem cerca de 400 por segundo e as 16 vagas dos Indexers (2 × a concorrência padrão de 8) cerca de 260, então o índice acompanha. "Todo mundo busca a mesma coisa" deixa a popularidade das consultas muito mais concentrada (Zipf 1,5). O cache absorve as consultas mais quentes, e o p95 cai para cerca de 38 ms.

Nos ajustes, um stream deixado nas 6 partições padrão do Kafka ficava cada vez mais para trás; 24 mantêm o índice atualizado.

## Por que a primeira tentativa falha

Uma primeira tentativa comum é o mesmo design sem o cache de consultas, por cerca de US$ 1.638 por mês. Toda busca chega ao Elasticsearch, e mesmo em um dia normal o shard mais ocupado não consegue acompanhar, porque as consultas populares caem todas nele. Os App Servers lotam esperando por ele, e cerca de 61% das requisições são descartadas, com p95 de cerca de 4,5 s. A reindexação piora, cerca de 73%, e as consultas quentes também, cerca de 66%.

Mais shards não resolvem. Uma consulta ainda vai para um shard, então o quente continua quente: 10 shards ainda descartavam requisições nos ajustes. Um pequeno cache na frente das consultas quentes faz o que mais shards não conseguem.

## O que o simulador deixa de fora

Relevância e ranqueamento não são simulados: toda resposta é só um resultado de 8 KB. Uma reindexação real reconstrói o índice enquanto atende tráfego, o que custa disco, memória e CPU; aqui são só chamadas mais lentas. As réplicas do próprio índice de busca também não são modeladas em detalhe.

## Coisas para testar

- Volte o stream para 6 partições e veja a latência até concluir das atualizações crescer ao longo da execução.
- Remova o cache de consultas e aumente o Elasticsearch para 10 shards. Compare o custo e os descartes.
- Reduza o TTL do cache para 5 s e execute "Um dia normal" de novo.
