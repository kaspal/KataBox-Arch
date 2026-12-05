# Solução comentada

## Para onde vai a carga

A 1.000 jogadores por segundo, o trabalho é dos matchers. Cada jogador ocupa um slot de matcher por cerca de 200 ms de matchmaking, então 1.000 × 0,2 s mantêm cerca de 200 slots ocupados, antes da escrita no DynamoDB. 4 instâncias Celery com concorrência de 64 dão 256 slots. Somando a escrita, um conjunto de 4 matchers fica cerca de 99% ocupado a 1.000 jogadores por segundo: ele absorve cerca de 1.000 por segundo e não tem nada de sobra.

Os testes ocultos pedem essa sobra. No sábado à noite chegam 2.000 jogadores por segundo durante 30 segundos, 1.000 por segundo a mais do que um conjunto de matchers absorve: cerca de 30.000 jogadores acumulados na fila. Quando uma região fica fora do ar, o que rodava ali se vai, e seus jogadores precisam ser pareados em outro lugar.

## O design de referência

O DNS Route 53, com um TTL de 30 s, manda os jogadores para duas regiões, us-east e eu-west. Cada região é uma pilha completa: um AWS ALB, App Servers Go com 2 instâncias, uma fila RabbitMQ, matchers Celery com 4 instâncias, concorrência de 64 e tempo de serviço de 200 ms, e uma tabela DynamoDB. Cada região faz o matchmaking dos seus próprios jogadores, então cada uma vê cerca de 500 por segundo. Isso custa cerca de US$ 2.698 por mês. O DynamoDB é a maior parte, cerca de US$ 829 por região, cobrado por escrita; os matchers custam US$ 280 por região, os App Servers US$ 140, o RabbitMQ US$ 70, os ALBs US$ 25 e o Route 53 US$ 11.

"Uma noite durante a semana" passa com um p95 de cerca de 550 ms e sem erros, com os matchers cerca de 50% ocupados.

"Sábado à noite" dobra o tráfego a partir dos 15 segundos, durante 30 segundos. Cada região agora vê cerca de 1.000 jogadores por segundo, que seus matchers ainda conseguem absorver: o p95 fica em cerca de 573 ms, e nada falha.

"Uma região fica fora do ar" corta a us-east aos 30 segundos, pelo resto de uma execução de 120 segundos. O teste permite 8% de erros, 92% de disponibilidade e um p95 de 10 s. Por cerca de 2 segundos, até as verificações de saúde do DNS perceberem, os jogadores da us-east ainda são mandados para lá e falham: cerca de 0,80% de erros no total. Depois a eu-west recebe todos os jogadores. Seus matchers rodam a cerca de 100%, mas dão conta, e o p95 fica em cerca de 608 ms.

Não há desafio de custo para este problema. O design mais barato que encontramos que passa em todos os testes custou cerca de 95% da referência: as escritas do DynamoDB são a maior parte da conta, e cada partida precisa ser gravada uma vez, seja qual for o resto do design.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é uma única região, us-east, com a mesma pilha: um AWS ALB, 2 App Servers, RabbitMQ, 4 matchers Celery e DynamoDB. Custa cerca de US$ 2.173 por mês e passa em "Uma noite durante a semana" com um p95 de cerca de 684 ms. Mas seus matchers ficam 99% ocupados: não há folga.

No sábado à noite a fila cresce cerca de 1.000 jogadores por segundo a mais do que os matchers conseguem absorver. As esperas sobem de 5 s para 20 s ao longo do pico, e o p95 fica em cerca de 29,5 s. A fila guardou todos os jogadores, mas não consegue fazê-los esperar menos: uma fila absorve um pico só se os workers tiverem folga para esvaziá-la. Quando a us-east fica fora do ar não há para onde ir, e cerca de 75% das requisições falham.

O ponto é este: dê folga aos matchers e coloque uma fila e seus workers em cada região. O matchmaking já é regional de qualquer forma, já que os jogadores querem uma partida perto deles, então duas regiões reduzem pela metade a carga que cada uma vê e transformam a perda de uma região em um failover de DNS.

## O que o simulador deixa de fora

A qualidade das partidas não é simulada: matchmakers reais buscam por faixa de habilidade e podem esperar mais por uma partida melhor. Cada jogador custa 200 ms fixos de matchmaking. Tamanhos de grupo, a latência entre um jogador e uma região distante e servidores de jogo fixos também não são simulados.

## O que experimentar

- Reduza os matchers da eu-west para 2 instâncias e rode "Uma região fica fora do ar". A região que sobra ainda dá conta?
- No design de uma região, aumente os matchers para 8 instâncias e rode "Sábado à noite". Compare o p95 e o custo com a referência de duas regiões.
- Aumente o TTL do Route 53 e rode "Uma região fica fora do ar" de novo. Veja se os erros antes do failover mudam.
