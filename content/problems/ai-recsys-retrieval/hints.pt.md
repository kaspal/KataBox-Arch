## 1

Toda falha de cache faz uma busca vetorial, e uma busca segura um dos 16 slots do shard. Quantas buscas por segundo um shard consegue terminar, e quanto disso um dia normal usa? Depois pense no comprador que abre o mesmo item que milhares de outros: para qual shard vai essa busca, e adicionar shards muda isso?

## 2

Uma busca em 5 milhões de vetores em um shard leva cerca de 15 ms, então um shard termina no máximo cerca de 1.000 buscas por segundo, menos quando a cauda lenta entra na conta. Um dia normal já o mantém cerca de dois terços ocupado. Mais shards acrescentam slots, mas as buscas de um item sempre caem no mesmo shard, então um único item muito popular pode afogar o shard dele, não importa quantos haja. A lista pronta é a mesma para todos que abrem esse item: um cache pode responder a essas requisições antes que elas cheguem à busca.

## 3

Coloque um AWS ALB na frente de 4 App Servers Go. Adicione um Cache Redis com 4 GB de memória e um TTL de 300 s, consultado pelos App Servers. Busque em um Vector Database Qdrant com 2 shards e 5 milhões de vetores. Reordene no NVIDIA Triton, 1 instância, tipo de modelo "Classificador".
