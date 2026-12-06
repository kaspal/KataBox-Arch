# Solução comentada

## Para onde vai a carga

Todo lote, ao vivo ou de backfill, termina em uma carga no warehouse, e essa é a única etapa cara. Uma carga ocupa um slot do warehouse por cerca de 300 ms na mediana e mais na cauda, então uma instância Snowflake com 8 slots carrega no máximo cerca de 8 / 0,3 ≈ 27 lotes por segundo, e cerca de 24 quando as cargas lentas entram na conta. A API de ingestão, o Stream e o Stream Processor são baratos e estão longe de ocupados.

No pico normal, 24 lotes ao vivo e 16 de backfill por segundo pedem 40 cargas por segundo. Duas instâncias (cerca de 48 por segundo) dão conta, a cerca de 86% ocupadas. Os testes ocultos tiram essa margem estreita duas vezes:

- A 5 vezes o ritmo, o backfill envia 80 lotes por segundo: 104 no total, mais que o dobro do que duas instâncias carregam.
- Na rajada ao vivo, chegam 60 lotes ao vivo por segundo sozinhos, mais do que duas instâncias conseguem carregar mesmo sem backfill nenhum.

Quando o pipeline pede mais cargas do que o warehouse consegue fazer, forma-se uma pilha no Stream, e a ordem em que o Stream a entrega decide quem espera. Um lote ao vivo é medido pela conclusão (até estar no warehouse), então um lote ao vivo que espera deixa os dashboards desatualizados. Um lote de backfill é medido pela resposta (até o Stream tê-lo), então um lote de backfill que espera não custa nada: ele foi confirmado no momento em que foi guardado. É a mesma divisão que a reconstituição de queda "A fila acumulada que soterrou os pedidos" usa; lá a pilha veio de uma degradação não planejada do armazenamento, aqui de um job planejado que alguém acelerou.

## O design de referência

Um AWS ALB envia os lotes para 2 App Servers Go, que os publicam em um Stream Apache Kafka com 32 Partições e "Ao vivo antes do volume (prioridade)" ativado. Um Stream Processor Apache Flink com 2 instâncias e Concorrência por instância 16 o consome e carrega cada lote em um Data Warehouse Snowflake com 3 Instâncias. Custa cerca de US$ 5.258 por mês: US$ 4.380 pelo warehouse, US$ 560 pelo Flink, US$ 153 pelo Kafka, US$ 140 pelos App Servers e US$ 25 pelo ALB. Três instâncias carregam cerca de 72 lotes por segundo, e as 32 partições e os 32 slots do Flink bastam para manter todos os 24 slots do warehouse ocupados. Uma hora de pico normal tem p95 de cerca de 584 ms, com o warehouse cerca de 57% ocupado.

"O backfill roda a 5 vezes o ritmo, no pico" multiplica o backfill por 5 durante o minuto inteiro. O pipeline recebe pedidos de 104 cargas por segundo e faz cerca de 72, então o backfill se acumula no Stream em cerca de 30 lotes por segundo. Com a prioridade ativada, cada lote ao vivo novo passa na frente de todo lote de backfill na fila, então os lotes ao vivo só esperam por um slot livre. O p95 é de cerca de 573 ms, sem erros e nada perdido: os lotes de backfill estão guardados e confirmados, e esperam a vez deles.

"Uma rajada ao vivo: 2,5 vezes os eventos ao vivo" envia 60 lotes ao vivo por segundo com o backfill nos 16 normais. Os 60 lotes ao vivo cabem nas 72 cargas por segundo com folga, e o backfill pega o que sobra e espera pelo resto. O p95 é de cerca de 818 ms.

As duas correções cobrem testes diferentes. A prioridade sozinha, nas duas instâncias da primeira tentativa, passa no backfill rápido (p95 de cerca de 479 ms), mas não na rajada: 60 lotes ao vivo por segundo são mais do que duas instâncias carregam, e os lotes ao vivo se acumulam uns atrás dos outros (p95 de cerca de 15,9 s). Três instâncias sem prioridade passam na rajada (p95 de cerca de 5,2 s), mas não no backfill rápido (p95 de cerca de 20,6 s). Quatro instâncias sem prioridade passam nos três testes por US$ 6.718, mas só porque o teste acaba: 104 lotes por segundo contra cerca de 96 cargas por segundo ainda é uma pilha que cresce, e os lotes ao vivo estão nela. Cinco instâncias passam do orçamento.

Para o desafio de custo, a busca encontrou um design a cerca de 30% do custo da referência (US$ 1.558): o mesmo pipeline com prioridade, um App Server e um warehouse ClickHouse de 3 instâncias em vez do Snowflake. O warehouse é cerca de 83% da conta da referência, e aqui uma instância ClickHouse faz as mesmas 8 cargas ao mesmo tempo por cerca de um sexto do preço. A meta é 50% do custo da referência. A prioridade continua fazendo o trabalho: sem ela, o warehouse mais barato falha no backfill rápido exatamente como o Snowflake.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo pipeline dimensionado para o pico normal: um Stream Kafka com 16 Partições e sem prioridade, Flink com 2 instâncias e Concorrência por instância 8, e um warehouse Snowflake com 2 Instâncias. Custa cerca de US$ 3.518 e passa na hora de pico normal com p95 de cerca de 632 ms, o warehouse cerca de 86% ocupado.

Quando o backfill roda a 5 vezes o ritmo, chegam 104 lotes por segundo e cerca de 48 são carregados. O Stream é primeiro a entrar, primeiro a sair, então cada lote ao vivo novo entra no fim de uma pilha que cresce cerca de 55 lotes por segundo. Um lote ao vivo espera mais de 10 s a partir de cerca de 19 s de teste, e mais de 30 s no fim dele. O p95 é de cerca de 41,3 s. Nada falha e nada se perde: todo lote ainda está no Stream. Os dashboards só estão desatualizados.

A rajada ao vivo também o quebra: 76 lotes por segundo contra 48, a mesma pilha crescente, um p95 de cerca de 33,8 s. Aqui a prioridade sozinha não teria bastado: só os lotes ao vivo já são mais do que duas instâncias conseguem carregar.

A lição é esta: um backfill que compartilha o pipeline ao vivo nunca pode ficar na frente do trabalho ao vivo, e o pipeline precisa ter espaço para o pico ao vivo sozinho. Deixe os registros ao vivo irem primeiro, deixe o backfill esperar no Stream, onde esperar é barato, e dimensione a etapa cara para a rajada ao vivo, não para a média.

## O que o simulador deixa de fora

O Kafka não tem prioridade de mensagens. "Ao vivo antes do volume (prioridade)" representa o que os times constroem no lugar: dois tópicos, com o processador sempre lendo primeiro o ao vivo, ou um pipeline separado (com Stream, processador e cluster de warehouse próprios) para o backfill. Os dois tipos de lote deste problema compartilham uma rota, então os testes avaliam só o pipeline compartilhado. Warehouses reais carregam micro-lotes por arquivos (Snowpipe, COPY) e cobram tempo de computação; aqui uma carga é um slot ocupado por cerca de 300 ms, e uma instância é cobrada por mês. A conclusão do próprio backfill não é avaliada, e o teste não verifica se ele chega a terminar; a leitura do histórico a partir do arquivo não é simulada, nem a substituição das linhas antigas pelas corrigidas (nem as duplicatas que uma nova execução criaria). Um Stream aqui guarda até 100.000 lotes em espera; além disso, as publicações são recusadas. Um backfill real roda por dias; cada teste vê um minuto dele.

## Coisas para testar

- Desative a prioridade na referência e execute o backfill rápido. Observe os lotes ao vivo esperando atrás da pilha do backfill.
- Ative a prioridade na primeira tentativa e execute a rajada ao vivo. Compare 60 lotes ao vivo por segundo com o que duas instâncias de warehouse conseguem carregar.
- Dê à referência 32 slots do Flink, mas só 16 Partições. Qual limite decide quantas cargas rodam ao mesmo tempo?
