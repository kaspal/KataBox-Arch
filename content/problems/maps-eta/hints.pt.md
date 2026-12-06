## 1

A maioria das requisições são tiles do mapa, e os mesmos poucos tiles são pedidos de novo e de novo. Depois pergunte a si mesmo: o feed de trânsito só melhora um pouco o horário de chegada. O que uma rota deve fazer quando o feed para de responder?

## 2

Coloque uma CDN na frente dos tiles para que a maioria deles nunca chegue ao armazenamento de objetos. Para as rotas, uma chamada opcional só é opcional se os seus servidores param de esperar por ela: um timeout de chamada curto limita quanto tempo uma chamada lenta prende um slot do servidor, e um circuit breaker para de chamar um feed que continua falhando, para que as rotas voltem na hora com horários de chegada por velocidades típicas.

## 3

Ligue o Client a uma CDN CloudFront com um TTL de 86.400 s (um dia), na frente do Amazon S3. Envie as rotas por um AWS ALB para App Servers em Go com 5 instâncias, o Timeout da chamada em 150 ms e o Circuit breaker com erros em 50%, e ligue-os a um Graph Database Neo4j com 3 instâncias.
