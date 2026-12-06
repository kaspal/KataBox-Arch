## 1

Durante uma implantação, quantos pedaços diferentes 3.000 nós pedem? E quantas vezes cada um é pedido?

## 2

Um pedaço é nomeado pelo digest e nunca muda, então a primeira cópia que alguém buscou serve para todos os outros. Se os downloads idênticos chegarem à API do registro, ela precisa levar a frota inteira. Pare-os antes que cheguem lá.

## 3

Coloque uma CDN (CloudFront, com "Agrupar misses (proteção contra stampede)" ligado) entre os nós e o Load Balancer, e ligue os nós só à CDN. Os pedaços de camada são respondidos na borda; as consultas de tag e os envios passam até a Registry API (Go, 2 instâncias), o S3 e o PostgreSQL.
