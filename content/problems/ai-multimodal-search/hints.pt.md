## 1

Três etapas, três tipos de servidor: duas GPUs e um índice vetorial. Em um dia normal, qual deles é o mais ocupado? Qual encheria primeiro com três vezes o tráfego? As GPUs são as mais caras, mas isso não faz delas o limite.

## 2

Uma busca sobre 100 milhões de vetores em um shard leva cerca de 48 ms e ocupa um dos 16 slots do shard, então um shard termina no máximo cerca de 330 buscas por segundo. Um dia normal já usa cerca de metade disso, e o tráfego de fim de ano é de 450 por segundo. Nenhum cache ajuda: cada consulta é diferente. Shards acrescentam slots, e as buscas de cada shard ficam um pouco mais rápidas porque ele guarda menos vetores. Depois confira os App Servers: eles seguram um slot durante a requisição inteira, e uma busca por foto é lenta.

## 3

Um AWS ALB na frente de 4 App Servers Go. Um cartão NVIDIA Triton com Tipo de modelo Embeddings e um com Tipo de modelo Classificador, 1 instância cada. Um Vector Database Qdrant com 3 shards e 100 milhões de vetores.
