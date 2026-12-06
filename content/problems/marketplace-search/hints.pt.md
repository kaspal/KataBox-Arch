## 1

Uma consulta sempre vai para o mesmo shard do índice de busca. O que acontece com esse shard quando um punhado de consultas compõe a maior parte do tráfego?

## 2

Coloque um pequeno cache de consultas na frente do mecanismo de busca, para que as consultas populares sejam respondidas da memória e o índice veja principalmente a cauda longa. Para as atualizações, deixe o change data capture do banco alimentar um stream e faça workers escreverem cada mudança no índice; depois confira quantas mudanças por segundo o stream consegue mover.

## 3

Conecte um Cache Redis com um TTL curto, por volta de 30 s, entre a Search API e o Elasticsearch: 200.000 respostas de 8 KB cabem na memória padrão. Conecte o PostgreSQL a um stream Kafka para as mudanças e deixe alguns Indexers Celery o consumirem. Um stream trabalha uma mensagem por partição de cada vez, e cada mudança leva cerca de 30 ms para ser indexada, então aumente as partições bem acima das 6 padrão, para cerca de 24.
