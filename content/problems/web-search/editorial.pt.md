# Solução comentada

## Para onde vai a carga

Com 8.000 rps, 7.600 requisições por segundo são buscas e 400 são escritas no índice. As buscas se distribuem entre 1.000.000 de consultas diferentes, mas não por igual: com Zipf 1,0, a consulta mais popular sozinha é cerca de 7% delas, mais de 500 por segundo. Um Search Index manda cada consulta para o shard que a guarda, então essa consulta sempre cai no mesmo shard, não importa quantos shards existam.

Os testes ocultos pressionam dois pontos fracos diferentes. Quando todo mundo busca a mesma coisa, o tráfego triplica para 24.000 rps, 22.800 buscas por segundo, e a concentração fica mais acentuada, Zipf 1,5: só a consulta do topo passa a ser bem mais de um terço de todas as buscas, milhares por segundo em um shard. Quando um nó de busca cai, o primário do índice some de vez a partir dos 20 segundos. O que estava só naquele card não está mais lá para responder.

## O design de referência

Um AWS ALB manda as requisições para 8 App Servers Go. As buscas passam em cache-aside por um Cache Redis com 8 GB de memória e TTL de 300 s, na frente de um card Elasticsearch, "search-a", com 6 shards. "search-a" está ligado com Replicar a um segundo card Elasticsearch, "search-b", também com 6 shards. As buscas se distribuem entre os dois cards; as escritas no índice vão para o primário. Isso custa cerca de US$ 2.183 por mês: US$ 750 por card Elasticsearch, US$ 560 pelos App Servers, US$ 98 pelo Redis e US$ 25 pelo ALB. Em "Um dia normal", o p95 é de cerca de 38 ms, sem erros.

O cache não é opcional com essa carga. Os ajustes mostraram por quê: sem cache, mesmo 10 shards e 8 App Servers falharam em um dia normal. A consulta mais popular vive em um shard, esse shard satura, e os App Servers enchem esperando por ele. Com o cache, as consultas populares são respondidas pelo Redis e nunca chegam ao Elasticsearch.

"Um nó de busca cai" derruba o primário do cluster de busca aos 20 segundos, de vez. Este teste permite 3% de erros e 97% de disponibilidade. A referência termina com cerca de 2,5% de erros. Os erros são as escritas no índice recusadas até a réplica ser promovida, e as buscas que estavam em andamento no primário quando ele morreu. As 2 Novas tentativas do cliente Web recuperam algumas delas; sem elas, a referência fica em cerca de 2,7%, perto demais do limite. As buscas continuam funcionando na réplica.

"Todo mundo busca a mesma coisa" triplica o tráfego a partir dos 15 segundos, por 30 segundos, com uma popularidade Zipf 1,5, então uma consulta fica com uma grande parte. O cache responde à consulta do momento: o p95 é de cerca de 26 ms, com cerca de 0,04% de erros. O preço é o frescor: um resultado em cache pode ter alguns minutos, o que não é problema para busca.

Não há desafio de custo aqui. O melhor design mais barato encontrado custou 91% da referência, não barato o suficiente para criar um. O segundo card Elasticsearch é uma grande parte da conta, e é o preço da lição.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design sem a réplica: um card Elasticsearch com 6 shards. Custa cerca de US$ 1.433 por mês e recebe Aceito em "Um dia normal", com um p95 de cerca de 39 ms. Também passa em "Todo mundo busca a mesma coisa", porque o cache fica com a consulta do momento.

"Um nó de busca cai" a quebra. A partir dos 20 segundos não sobra índice: toda escrita no índice falha, e também toda busca que precisa do índice. A execução termina com cerca de 13% de erros, muito acima dos 3% que o teste permite.

A lição é esta: dois hábitos separados. Replique o índice, porque perder um nó não pode ser uma queda. E ponha em cache a cabeça da distribuição de consultas, porque o sharding espalha muitas consultas mas não consegue dividir uma consulta popular.

## O que o simulador deixa de fora

Ranqueamento, rastreamento e construção do índice não são simulados. Shards de réplica do Elasticsearch dentro de um card também não são simulados: a propriedade de réplicas não muda o resultado, então aqui um segundo card é a réplica. Um mecanismo de busca real manda uma consulta para todos os shards e junta as respostas (scatter-gather); aqui uma consulta vai para um shard. Regras sobre quão frescos os resultados precisam ser ficam de fora.

## Coisas para experimentar

- Remova o Cache Redis da referência e execute "Um dia normal". Depois aumente o Elasticsearch para 10 shards e execute de novo: o shard da consulta popular ainda enche?
- Remova "search-b" e execute "Um nó de busca cai". Compare os erros antes e depois dos 20 segundos em Resultados.
- Baixe o TTL do cache para 30 s e execute "Todo mundo busca a mesma coisa". Observe quanto mais da consulta do momento chega ao Elasticsearch.
