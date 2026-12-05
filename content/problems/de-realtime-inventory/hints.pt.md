## 1

Uma contagem fica desatualizada do commit até o modelo de leitura receber a mudança. Se o modelo de leitura é atualizado uma vez por minuto, cada mudança deixa seu item desatualizado por cerca de meio minuto em média. Quantos itens são isso a 50 mudanças por segundo, e a 1.000? Os itens populares, que a maioria dos compradores consulta, são os que mais mudam.

## 2

Aplique cada mudança por si só, assim que ela é confirmada: o log de mudanças do banco de dados alimenta um Stream, e um consumidor grava cada mudança no Cache em milissegundos. Depois dimensione o pipeline para a promoção: cada mudança segura um slot de consumidor por cerca de 10 ms, e o Stream entrega uma mudança por partição por vez. Quantas mudanças estão em andamento a 1.000 por segundo?

## 3

Ligue o PostgreSQL com uma ligação Publicar ao Apache Kafka com 16 partições. O Apache Flink com 4 instâncias (16 slots) e Janela em Nenhum o consome, lê o PostgreSQL e grava no Redis. Na frente: um AWS ALB e 2 App Servers Go, lendo o Redis em cache-aside com o PostgreSQL atrás dele.
