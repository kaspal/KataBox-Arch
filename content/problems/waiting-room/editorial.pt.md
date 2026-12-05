# Solução comentada

## Para onde vai a carga
Na véspera da venda, 400 compradores por segundo fazem checkout. Cada checkout segura um dos 100 slots de transação do banco de dados por cerca de 20 ms na mediana, então o PostgreSQL fica cerca de 10% ocupado. Qualquer design passa nisso.

"A venda abre" é o dia de verdade. O tráfego salta 50 vezes, para 20.000 compradores por segundo, nos primeiros 6 segundos: cerca de 120.000 pessoas. Com 100 slots de cerca de 20 ms cada, o banco de dados termina no máximo cerca de 5.000 checkouts por segundo na mediana, e menos na prática, porque algumas transações levam muito mais que a mediana. Então por 6 segundos chegam pelo menos 15.000 compradores por segundo que o banco de dados não consegue atender naquele segundo.

Nada no design muda esse número. A única escolha é o que acontece com esses compradores: eles recebem um erro, ou esperam a vez deles?

## O design de referência
Um AWS ALB envia os compradores a 2 App Servers Go, a porta de entrada. Cada um coloca o comprador em uma Queue RabbitMQ, a sala de espera, e responde na hora. Admission Workers Celery, 3 instâncias com 32 slots cada, pegam compradores do começo da Queue e rodam o checkout deles no PostgreSQL. O tempo do comprador corre até esse checkout ser confirmado.

Ele custa cerca de US$ 705 por mês: US$ 260 para o PostgreSQL, US$ 210 para os workers, US$ 140 para os App Servers, US$ 70 para o RabbitMQ e US$ 25 para o ALB. Três propriedades diferem dos valores padrão, e cada uma é a lição:
- **96 slots de admissão: 3 instâncias × concorrência de 32.** São menos que os 100 slots de transação do banco de dados, então os workers nunca pedem ao banco de dados mais checkouts do que ele consegue rodar ao mesmo tempo. Nada se acumula dentro do banco de dados, e nada é recusado. Enquanto a fila está longa, todo slot está ocupado, então a fila anda mais ou menos tão rápido quanto o banco de dados permite.
- **Profundidade máxima de 500.000.** Com os 100.000 padrão a fila transborda durante a corrida: a Queue recusa compradores, e cerca de 2,5% das requisições falham. 500.000 têm espaço para todos que chegam nos primeiros segundos, várias vezes.
- **Tempo de serviço de 5 ms,** o trabalho de admissão que o enunciado dá.

Na véspera da venda, o p95 até um checkout concluído é de cerca de 80,6 ms. Quando a venda abre, ninguém vê um erro e ninguém se perde; o p95 até um checkout concluído é de cerca de 34,5 s, contra a meta de 60 s. Na média do teste de 90 segundos, os workers ficam cerca de 61% ocupados e o banco de dados cerca de 44%: ocupados durante a corrida e o esvaziamento, e muito menos antes e depois.

Esta não é a mesma fila que uma fila de pagamentos que responde ao comprador na hora e cobra depois. Aqui o checkout do comprador é o que espera, e a espera é julgada. A sala de espera mantém o trabalho em ordem: o banco de dados roda no ritmo que consegue, e os compradores que ainda não podem ser atendidos seguram um lugar na fila em vez de uma requisição com falha.

Para o desafio de custo, a busca não encontrou nada abaixo de 80% do custo do design de referência: o melhor design que ela provou ficou em 80%, por pouco sem alcançar a meta.

## Por que a primeira tentativa quebra
Uma primeira tentativa comum tem um AWS ALB na frente de 4 App Servers Go que rodam eles mesmos cada checkout no PostgreSQL. Ela custa cerca de US$ 565 por mês e passa em "A véspera da venda" com um p95 de cerca de 74,5 ms.

"A venda abre" a quebra. Cada App Server segura um slot durante o checkout inteiro do comprador, e 20.000 compradores por segundo precisam de muito mais slots do que 4 App Servers têm. Eles enchem e descartam requisições, e cerca de 61,4% das requisições falham, com um p95 de cerca de 608 ms. Esses compradores não tiveram um checkout mais lento. Tiveram uma página de erro, nos primeiros segundos de uma venda pela qual tinham esperado.

Mais App Servers não resolvem. Com 16 deles, cerca de 62,6% das requisições ainda falham: agora a multidão chega ao banco de dados, que consegue rodar 100 checkouts ao mesmo tempo, e é a fila dele que transborda. Esse design também custa cerca de US$ 1.405 por mês, acima do orçamento.

O tamanho do pool de admissão corta dos dois lados:
- **Poucos demais.** Os workers Celery padrão, 2 instâncias com 8 slots cada, admitem muito menos compradores por segundo do que o banco de dados aguentaria. Ninguém recebe um erro, mas a fila esvazia tão devagar que a espera p95 passa de um minuto.
- **Demais.** 10 instâncias com 64 slots cada mandam a multidão ao banco de dados de novo, só um passo depois. O banco de dados recusa checkouts além do que consegue rodar e enfileirar, os workers tentam de novo, e depois de 3 tentativas com falha um comprador é descartado: cerca de 38.883 compradores perdidos. Isso também custa cerca de US$ 1.195 por mês.

A questão: quando a demanda está muito acima do que um sistema aguenta, uma sala de espera transforma um estouro de manada em uma fila ordenada. Coloque todos na fila de uma vez, depois admita-os a uma taxa logo abaixo do que o gargalo aguenta: rápido o bastante para a fila andar, devagar o bastante para o gargalo nunca recusar.

## O que o simulador deixa de fora
Salas de espera reais distribuem tokens assinados, mantêm a página do comprador consultando seu lugar na fila, bloqueiam bots e param de admitir quando o estoque acaba; aqui todo comprador consegue fazer o checkout, e a ordem da fila é tudo o que é modelado. A admissão aqui é ritmada pelo número de slots de worker. Sistemas reais muitas vezes ritmam por uma taxa fixa, e a ajustam enquanto a venda acontece.

## Coisas para testar
- Reduza a profundidade máxima da Queue para os 100.000 padrão e rode "A venda abre". Conte os compradores recusados.
- Aumente os Admission Workers para 10 instâncias com 64 slots cada e rode de novo. De onde vêm os compradores perdidos?
- Reduza-os para 2 instâncias e observe a espera p95.
