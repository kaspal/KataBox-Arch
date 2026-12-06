## 1

Quantos dados há nos 50 rankings juntos, e quantas vezes por segundo eles são lidos?

## 2

Um conjunto de dados pequeno e quente, lido milhares de vezes por segundo, pertence à memória. Sorted sets mantêm as pontuações em ordem conforme chegam, então ler os 100 primeiros é barato.

## 3

Use o Redis como armazenamento, sem TTL, e adicione uma réplica por uma aresta Replicate com um failover curto. Coloque App Servers Go suficientes atrás do Load Balancer para carregar o dobro do tráfego normal.
