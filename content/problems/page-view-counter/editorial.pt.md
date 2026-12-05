# Solução comentada

## Para onde vai a carga

A 3.000 requisições/s, cerca de 2.970 são visualizações de página e cerca de 30 são leituras do dashboard. Cada visualização vai do Collector para o stream, depois para um Counter, que gasta 2 ms no incremento e grava no PostgreSQL. Com os saltos e a escrita, uma visualização leva cerca de 8 a 10 ms para ser contada.

Cada partição entrega uma mensagem de cada vez, então o número de partições limita quantas visualizações estão sendo contadas ao mesmo tempo, não importa quantos Counters você adicione. A cerca de 9 ms por visualização, uma partição conta mais ou menos 110 visualizações por segundo: 32 partições contam cerca de 3.500 a 4.000 por segundo, e 48 contam cerca de 5.000 a 6.000. Os Counters precisam de pelo menos tantos slots quanto partições, senão algumas partições ficam ociosas.

## O design de referência

O Collector, 2 instâncias Go atrás de um Load Balancer, publica cada visualização em um stream Kafka com 48 partições. 8 instâncias de Counter Celery o consomem; com a concorrência padrão do Celery, de 8, são 64 slots, o suficiente para manter as 48 partições ocupadas. Os Counters gravam no PostgreSQL. Para o dashboard, o Collector lê primeiro um Cache Redis, com TTL de 10 segundos, e o preenche a partir do PostgreSQL em caso de falha de cache. Isso custa cerca de US$ 1.162 por mês, e em um dia normal as visualizações são contadas com um p95 de cerca de 32 ms.

"A página inicial viraliza" dobra o tráfego por 15 segundos, a partir dos 20 segundos, e permite um p95 de 10 segundos. Chegam cerca de 5.940 visualizações por segundo, no limite do que 48 partições conseguem contar, então uma fila acumulada se forma e depois se esvazia: o p95 é de cerca de 5,5 s. "Os consumidores ficam lentos" soma 10 ms a cada mensagem em todo card de Worker por 20 segundos, a partir dos 15 segundos, com o mesmo limite de 10 s. A cerca de 19 ms por visualização, 48 partições contam só cerca de 2.500 por segundo, um pouco menos do que chega. A pequena fila acumulada se esvazia quando os Workers se recuperam: o p95 é de cerca de 4,4 s.

O cache mantém as leituras do dashboard longe do banco de dados ocupado. As suas contagens podem estar até 10 segundos atrasadas, e o juiz reporta cerca de 25% das leituras do dashboard como desatualizadas: tudo bem para um dashboard de estatísticas, então isso não é avaliado aqui.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum usa 32 partições e 4 instâncias de Counter, ou seja, 32 slots, e nenhum cache: o dashboard lê o PostgreSQL diretamente. Passa em "Dia normal", mas com um p95 de cerca de 2,4 s, já perto do limite de 3 s. 2.970 visualizações por segundo são a maior parte do que 32 partições conseguem contar, então qualquer rajada fica na fila.

O teste viral passa muito desse teto: a fila acumulada cresce durante os 15 segundos inteiros e o p95 chega a cerca de 18,3 s. Quando os Workers ficam lentos, 32 partições contam só cerca de 1.700 visualizações por segundo, e o p95 chega a cerca de 12,1 s. Adicionar instâncias de Counter não ajudaria em nenhum dos testes: as partições são o limite.

## O que o simulador deixa de fora

Contadores reais somam muitas visualizações em memória e gravam o total de cada página uma vez por segundo, o que corta enormemente as escritas no banco de dados. O simulador conta cada visualização separadamente, então este problema mede partições e capacidade dos consumidores no lugar disso.

A contagem exatamente uma vez também não é simulada. Na vida real, uma visualização enviada de novo poderia ser contada duas vezes.

## Coisas para testar

- Mantenha 32 partições e suba os Counters para 16 instâncias. O p95 viral quase não se move.
- Coloque 48 partições, mas deixe 4 instâncias de Counter (32 slots). Observe quantas partições ficam ociosas.
- Reduza o TTL do cache para 2 segundos e compare a taxa de leituras desatualizadas.
