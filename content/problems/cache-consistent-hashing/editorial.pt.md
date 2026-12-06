# Solução comentada

## Para onde vai a carga

Chegam 19.600 leituras de produto e 400 atualizações por segundo. Uma leitura de produto custa ao banco de dados cerca de 20 ms, então um cartão PostgreSQL com 100 slots responde cerca de 5.000 delas por segundo. Só as leituras precisariam de quatro cartões de banco de dados. É o cache que torna o design acessível: com 16 GB cabem todos os produtos, e com um TTL de uma hora quase toda leitura é um acerto de cache. Em um dia normal o primário fica cerca de 11% ocupado, principalmente com atualizações, e a réplica cerca de 1%.

Então o banco de dados é dimensionado para as falhas de cache, e as falhas de cache são poucas até o cluster de cache mudar de forma. Quando um nó entra ou sai, cada chave que o cliente agora coloca em outro nó tem uma falha de cache uma vez:
- com **hash módulo nós**, o nó de uma chave é `hash mod n`. Passar de 8 para 9 nós muda essa resposta para cerca de 8 chaves em 9 (1 − 1/9). Perder um de 8 a muda para cerca de 7 em 8;
- com **hashing consistente**, cada nó é dono de fatias de um anel. Um nó novo pega cerca de 1/9 das chaves dos outros; um nó perdido entrega o seu 1/8 aos vizinhos. Todas as outras chaves ficam onde estavam.

O primeiro caso é quase esvaziar o cache inteiro no pico. O segundo é um surto pequeno e curto que o banco de dados aguenta.

## O design de referência

Os compradores chegam a 6 App Servers Go por um AWS ALB. Os App Servers leem um Cache Redis de 8 nós e 16 GB com um TTL de 3.600 s e **a distribuição das chaves em hashing consistente**. As falhas de cache vão para um primário PostgreSQL com uma réplica (uma conexão Replicar), e as atualizações vão para o primário. Os dois cartões SQL mantêm o tempo de serviço de 20 ms que o enunciado fixa.

Custa cerca de US$ 1.160 por mês: US$ 420 pelos App Servers, US$ 260 cada pelo primário e pela réplica, US$ 195 pelo cache e US$ 25 pelo load balancer. Um dia normal tem um p95 de cerca de 19,8 ms, com os App Servers cerca de 41% ocupados e o cache cerca de 22%. O pico da noite (1,3 vez o tráfego) mantém o p95 em cerca de 19,8 ms, com os App Servers cerca de 47% ocupados.

"Um nono nó de cache entra no pico" muda o cluster para 9 nós aos 20 s, de vez. Cerca de uma chave em nove se move. As falhas de cache dessas chaves chegam ao banco de dados de uma vez, e depois diminuem à medida que cada chave é preenchida de novo. Ao longo do teste o primário fica cerca de 24% ocupado e a réplica cerca de 14%. O p95 fica em cerca de 28,2 ms, sem erros.

"Um nó de cache cai e é substituído 20 s depois" move as chaves duas vezes: para 7 nós aos 20 s, e de volta para 8 aos 40 s, quando o substituto começa vazio. O primário fica cerca de 33% ocupado ao longo do teste e a réplica cerca de 23%. O p95 fica em cerca de 33,7 ms, sem erros.

Props alteradas em relação ao padrão:
- **Distribuição das chaves do cache: hashing consistente** (padrão hash módulo nós). Esta é a lição: ela decide se uma mudança de nó move um nono das chaves ou quase todas.
- **Memória do cache 16 GB** (padrão 2 GB). 4 milhões de produtos de 2 KB precisam de 8 GB. Com 2 GB, três quartos do catálogo nunca cabem, cada leitura deles vai para o banco de dados, e até um dia normal falha com um p95 de cerca de 50,1 ms.
- **TTL do cache 3.600 s** (padrão 300 s). Um produto muda raramente. Com 5 minutos, as chaves da cauda longa expiram antes da próxima leitura: em um dia normal o primário fica cerca de 65% ocupado em vez de 11% e o p95 fica em cerca de 47,2 ms, e a entrada do nó o leva a cerca de 50,1 ms, uma violação do SLO.
- **Instâncias de App Server 6** (padrão 2). Com 2 instâncias, os slots enchem em um dia normal e cerca de 18,5% das requisições são descartadas. Com 6 elas ficam cerca de 41% ocupadas, então os slots presos enquanto um surto de falhas de cache espera o banco de dados não se esgotam.
- **Uma réplica**. O nó que cai e volta move as chaves duas vezes em 20 segundos. Sem a réplica, esse teste falha com um p95 de cerca de 58,7 ms.

O `stampede_guard` do cache (agrupar as falhas de cache da mesma chave) fica desligado. Aqui ele não muda nada mensurável: as chaves movidas estão espalhadas por milhões de produtos, então duas falhas de cache da mesma chave raramente se sobrepõem.

Para o desafio de custo, um design de prova custa US$ 783, 67% da referência. Ele mantém a mesma forma com cartões Aurora PostgreSQL (US$ 190 cada em vez de US$ 260), 4 App Servers e 8 GB de cache, que ainda guarda o catálogo inteiro. Os App Servers dele ficam cerca de 79% ocupados no teste da perda do nó, com pouca margem.

## Por que a primeira tentativa quebra

A primeira tentativa óbvia é o mesmo design com a distribuição das chaves do cache no padrão, hash módulo nós. Custa os mesmos US$ 1.160 e passa nos dois testes visíveis exatamente como a referência: a distribuição não faz diferença até o número de nós mudar.

Quando o nono nó entra, cerca de 89% das chaves se movem de uma vez. As leituras de todas elas têm falha de cache e vão juntas para o banco de dados: ao longo do teste o primário fica cerca de 70% ocupado e a réplica cerca de 63%, contra 24% e 14% com um anel. Os App Servers seguram os seus slots enquanto esperam, ficam sem eles e descartam requisições. Cerca de 28,4% de todas as requisições do teste falham, e o p95 chega a cerca de 363 ms. Perder um nó é pior, porque as chaves se movem duas vezes: cerca de 32,5% das requisições falham, e o p95 fica em cerca de 393 ms.

A saída com a distribuição por módulo é um banco de dados dimensionado para um esvaziamento completo no pico, pago todo mês para cobrir um evento que acontece a cada poucas semanas. A lição é esta: com a distribuição por módulo, cada mudança de nó esvazia quase o cache inteiro. Um anel de hash limita o estrago à parte de um nó, então o banco de dados só precisa de espaço para essa parte.

## O que o simulador deixa de fora

Um anel de hash real coloca cada nó em muitos pontos virtuais para que as fatias fiquem equilibradas; aqui a parte movida é exatamente a fórmula acima. Clientes de cluster reais (os hash slots do Redis Cluster, os clientes Memcached com ketama) também podem migrar chaves em segundo plano ou redirecionar os clientes, o que o simulador não modela. A capacidade não muda com o número de nós neste modelo, como se um nó perdido fosse substituído vazio na hora. As atualizações não invalidam o produto em cache, então a execução relata leituras desatualizadas; este problema não as limita.

## Coisas para experimentar

- Mude a distribuição das chaves da referência para hash módulo nós e rode os testes ocultos. Observe a parte ocupada do banco de dados e os descartes dos App Servers nos segundos depois da mudança.
- Remova a réplica e rode os dois testes ocultos. Qual deles falha, e por que esse?
- Volte o TTL do cache para 300 s e compare a carga do banco de dados em um dia normal.
