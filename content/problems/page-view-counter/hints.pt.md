## 1

Os Workers que contam as visualizações as pegam de um stream. Quantas visualizações esse stream consegue entregar ao mesmo tempo, e adicionar Workers muda esse número?

## 2

Em um stream, cada partição entrega uma mensagem de cada vez, então o número de partições limita quantas visualizações estão sendo contadas ao mesmo tempo. Uma visualização leva cerca de 8 a 10 ms para ser contada. Calcule quantas visualizações por segundo as suas partições conseguem contar, e deixe espaço para o dobro do tráfego ou para Workers mais lentos.

## 3

Dê ao stream Kafka cerca de 48 partições, e dê aos Counters pelo menos tantos slots quanto partições: o Celery roda 8 por instância por padrão, então 8 instâncias dão 64. Coloque um Cache Redis na frente do banco de dados para o dashboard, com um TTL curto, como 10 segundos.
