# Solução comentada

## Para onde vai a carga

A 1.000 requisições por segundo, 800 são leituras online, 198 são atualizações de features e 2 são leituras de treinamento. Elas querem armazenamentos diferentes.

Um Data Warehouse gasta cerca de 300 ms em cada consulta, e uma instância roda 8 por vez, então uma instância responde no máximo cerca de 8 / 0,3 ≈ 27 consultas por segundo. Servir todas as 800 leituras online a partir dele manteria 800 × 0,3 = 240 consultas em andamento: 30 instâncias, cerca de US$ 44.000 por mês, e ainda um p95 de pelo menos 300 ms contra uma meta de 50 ms. As 2 leituras de treinamento por segundo são diferentes: cada uma leva cerca de 0,8 s (300 ms mais 0,5 GB a 1 GB/s), e juntas elas varrem 2 × 0,5 = 1 GB por segundo. As instâncias de um warehouse dividem sua taxa de varredura entre as consultas que rodam ao mesmo tempo, então isso é todo o 1 GB/s de uma instância, e uma promoção que triplica o tráfego precisa de 3 GB/s: três instâncias. Esse é o trabalho para o qual um warehouse foi feito.

As atualizações são uma questão de atualidade. Na referência, cada uma espera apenas alguns milissegundos pela sua escrita, então um punhado de slots acompanha 198 por segundo. A lentidão oculta adiciona 100 ms a cada registro: então 198 × 0,1 ≈ 20 registros precisam estar em andamento ao mesmo tempo, e o número em andamento é limitado pelas partições do Stream ou pelos slots do Stream Processor, o que for menor. Abaixo de 20, o Stream guarda o excesso e o atraso cresce a cada segundo.

## O design de referência

Um AWS ALB envia o tráfego para 2 App Servers em Go e um Generic Microservice. Para uma previsão, o App Server lê a linha do usuário de um NoSQL Store ScyllaDB com 1 partição: o armazenamento online, que guarda todos os usuários. Para um evento, ele publica em um Stream Apache Kafka com 32 partições. O Apache Flink, 4 instâncias com concorrência de 8 (32 slots), consome o Stream e grava as novas features de cada usuário no mesmo ScyllaDB. O Microservice, o serviço de features offline, envia as leituras de treinamento para um Data Warehouse Snowflake com 3 instâncias. Nada online toca o warehouse.

Custa cerca de US$ 5.578 por mês: US$ 4.380 para o Snowflake, US$ 560 para o Flink, US$ 250 para o ScyllaDB, US$ 153 para o Kafka, US$ 140 para os App Servers, US$ 70 para o Microservice e US$ 25 para o ALB. O Snowflake cobra apenas enquanto roda, mas uma leitura de treinamento a cada meio segundo o mantém rodando o mês todo. Em um dia normal, o p95 é de cerca de 23,2 ms, sem erros; o ScyllaDB e o Flink ficam cerca de 4% ocupados, e o warehouse usa cerca de um terço da sua taxa de varredura.

"Uma promoção: o triplo do tráfego durante 30 s" triplica tudo a partir dos 20 segundos, em uma execução de 90 segundos. O ScyllaDB responde a cada usuário em poucos milissegundos, não importa quantos usuários diferentes cheguem, e o Flink tem slots sobrando. As três instâncias do warehouse varrem os 3 GB por segundo das leituras de treinamento. O p95 fica em cerca de 23,2 ms, sem erros. Com 2 instâncias, as leituras de treinamento ficam na fila durante a promoção e cerca de 0,08% das requisições falham, perto demais do limite de 0,1%; com 1, cerca de 0,15% falham até em um dia normal.

"O processador de stream fica lento durante 30 s: as features ainda precisam chegar em até 1 s" adiciona 100 ms a cada registro do Flink a partir dos 20 segundos, durante 30 segundos. Como cada atualização fica mais lenta por definição, o limite de p95 deste teste é 1 s em vez de 50 ms: o que ele verifica é que a fila acumulada não cresce. Com 32 slots e 32 partições, o Flink precisa de cerca de 20 registros em andamento e ainda tem espaço, então cada atualização simplesmente leva cerca de 100 ms a mais. O p95 é de cerca de 112,9 ms, sem erros e sem atualizações perdidas. As 4 instâncias estão lá para este teste: em um dia normal o Flink fica quase ocioso.

Não há desafio de custo para este problema. O warehouse é a maior parte da conta, e os designs mais baratos da busca apenas trocam o Snowflake por outro produto.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum mantém as features onde elas já estão, no warehouse, e coloca um Cache na frente dele. Os App Servers olham em um Cache Redis com 4 GB de Memory e um TTL de 3.600 s (uma hora), e em uma falha de cache leem um Data Warehouse Snowflake com 2 instâncias. O Flink, com seus valores padrão (2 instâncias, concorrência de 4), grava cada atualização direto no Redis, e o Kafka tem as suas 6 partições padrão. Custa cerca de US$ 3.497: US$ 2.920 disso são as duas instâncias do warehouse.

Ela passa em "Um dia normal" com um p95 de cerca de 23,2 ms. Os usuários mais ativos estão sempre no Redis, e as falhas de cache são poucas o suficiente para o warehouse, que já fica cerca de 84% ocupado.

A promoção a quebra: cerca de 40,2% de erros e um p95 de cerca de 1.572 ms. O triplo do tráfego traz muito mais usuários que não estão no Cache, e cada leitura deles vira uma consulta de 300 ms no warehouse. Duas instâncias rodam 16 por vez; o resto fica na fila, a fila enche, e as leituras atrás dela falham. Uma terceira instância não a salva: o design passa a custar cerca de US$ 4.957 e ainda falha em cerca de 25,5% das requisições na promoção.

A lentidão também a quebra, por um segundo motivo: um p95 de cerca de 5.924 ms contra o limite de 1 s. Com 6 partições, o Flink só pode ter 6 registros em andamento; a cerca de 100 ms cada, isso dá cerca de 60 atualizações por segundo, contra 198 chegando. O Stream guarda o resto e nada se perde, mas o atraso cresce cerca de 0,7 s a cada segundo, até cerca de 20 s no fim da lentidão.

O ponto é este: leituras online e leituras de treinamento são cargas de trabalho diferentes. O serviço online precisa de um armazenamento que guarde as features de todos os usuários e responda qualquer uma delas em milissegundos, mantido atualizado pelo stream conforme os eventos chegam. O warehouse é onde o treinamento lê o histórico; um cache na frente dele só esconde sua latência para os usuários que ele viu recentemente. E um caminho de stream precisa de folga em partições e slots, para que um minuto lento não vire um atraso crescente.

## O que o simulador deixa de fora

A carga diária no warehouse e a primeira cópia de cada usuário no armazenamento online não são simuladas; os testes começam com as duas já prontas. A correção point-in-time das leituras de treinamento (ler cada feature como ela era no momento do rótulo, para que um modelo nunca treine com o futuro) não é simulada, e a divergência entre as features usadas no treinamento e no serviço também não. Cada evento é uma atualização da linha de um usuário; as agregações em janela do Flink e o seu estado não são modelados aqui. Os valores das features não são verificados, só quando elas chegam. A replicação do ScyllaDB entre nós não é simulada, e os preços do ScyllaDB e do Flink são valores didáticos no registro que ainda precisam de uma fonte.

## Coisas para tentar

- Dê à primeira tentativa o caminho de stream da referência (32 partições, Flink com 32 slots). Qual teste oculto ainda falha, e por quê?
- Configure o Flink com 2 instâncias (16 slots) na referência e rode a lentidão. Com cerca de 20 registros necessários em andamento, observe o atraso.
- Reduza o Kafka para 6 partições e mantenha os 32 slots do Flink. Qual dos dois limites decide agora?
