# Solução comentada

## Para onde vai o tempo

No pico, chegam 225 buscas e 25 rastreamentos por segundo. Os rastreamentos são trabalho leve para o armazenamento; as buscas decidem o design.

Uma busca no catálogo procura palavras em qualquer parte do nome ou da descrição de uma tabela. Em SQL isso é `LIKE '%word%'`, e um curinga no início não pode usar um índice comum: cada busca lê os 2,5 MB inteiros de metadados, cerca de 200 ms na mediana. Um card PostgreSQL roda 100 consultas ao mesmo tempo, então termina no máximo cerca de 100 ÷ 0,2 = 500 buscas por segundo, e só quando todas as conexões estão ocupadas o tempo todo. Em um dia normal, 225 por segundo mantêm cerca de 45 conexões ocupadas. Na segunda de manhã, 2,5 × 225 ≈ 560 por segundo precisam de cerca de 112: mais do que o card tem.

Um Search Index faz essa leitura uma vez, quando um crawler grava os metadados da tabela, e depois responde a uma busca em cerca de 20 ms. Um card Elasticsearch tem 26 threads de busca (2 shards de 13), então termina cerca de 1.300 buscas por segundo, por um preço parecido.

As buscas não têm um ponto quente para pôr em cache: 2.000.000 de buscas diferentes com uma popularidade plana (Zipf 0,6) significam que quase toda busca é nova. É por isso que não há cache neste problema.

Os rastreamentos são uma questão de dimensionamento. Um rastreamento segura um slot de conector enquanto a API da fonte responde (cerca de 150 ms na mediana, com uma cauda lenta) e enquanto a escrita é guardada: cerca de 0,3 s em média. 25 rastreamentos por segundo mantêm cerca de 8 slots ocupados; quando um novo data warehouse é conectado, cinco vezes os rastreamentos mantêm cerca de 40 ocupados.

## O design de referência

Um AWS ALB envia as buscas a 2 App Servers Go, que as executam em um Search Index Elasticsearch nos valores padrão. Um Scheduler Airflow publica as tabelas a rastrear em uma Queue RabbitMQ. O Kafka Connect, 2 instâncias com uma concorrência de 32 (64 slots), pega cada tabela da Queue, pergunta sobre ela à API de metadados da fonte e grava a resposta no mesmo Elasticsearch.

Ele custa cerca de US$ 645 por mês: US$ 250 para o Elasticsearch, US$ 140 para os App Servers, US$ 140 para o Kafka Connect, US$ 70 para o RabbitMQ, US$ 25 para o ALB e US$ 20 para o Airflow.

Em "Um dia útil normal" o p95 é de cerca de 240 ms, sem erros. Esse p95 vem dos rastreamentos, medidos até a conclusão; uma busca responde em algumas dezenas de milissegundos. O Elasticsearch fica cerca de 23% ocupado e o Kafka Connect cerca de 12%.

"Segunda de manhã: duas vezes e meia as buscas" roda cerca de 560 buscas por segundo por 90 s. O Elasticsearch fica cerca de 54% ocupado, e o p95 é de cerca de 93 ms (as buscas agora são uma parcela ainda maior das requisições), sem erros.

"Um novo data warehouse é conectado: cinco vezes os rastreamentos" roda 125 rastreamentos por segundo por 90 s. O Kafka Connect fica cerca de 60% ocupado, o Elasticsearch cerca de 32%, e o p95 é de cerca de 489 ms, sem erros e sem rastreamentos perdidos.

Por que o Kafka Connect tem 2 instâncias com uma concorrência de 32: nos valores padrão (1 instância, 4 slots) ele não acompanha nem em um dia normal, já que cerca de 8 rastreamentos precisam estar em andamento. A Queue guarda o resto, nada se perde, mas o p95 cresce para cerca de 27 s. Com 1 instância de 32 slots o dia normal passa, e o novo data warehouse falha com um p95 de cerca de 16 s: 40 rastreamentos em andamento precisam de mais de 32 slots.

Para o desafio de custo, a busca não encontrou nenhum design abaixo de 80% do custo do design de referência que passe em todos os testes (o melhor dela foi US$ 555, 86%), então este problema não tem desafio.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum mantém o catálogo onde as tabelas costumam ficar: um SQL Database PostgreSQL. Os App Servers buscam nele com `LIKE`, e os mesmos crawlers gravam nele. Ela custa cerca de US$ 655, mais ou menos o mesmo que o design de referência, e passa em "Um dia útil normal" com um p95 de cerca de 632 ms. O PostgreSQL fica cerca de 56% ocupado.

Na segunda de manhã ela desaba. Cerca de 560 buscas por segundo, cada uma segurando uma conexão por cerca de 200 ms, precisam de mais conexões do que o PostgreSQL tem. A fila dele enche, os App Servers esperam por ele até os próprios slots acabarem, e cerca de 27,1% das requisições falham, com um p95 de cerca de 3,3 s. Os crawlers estão bem; o armazenamento é que não acompanha as leituras.

Mais bancos de dados são uma saída cara. Uma réplica do PostgreSQL (leituras distribuídas pelas duas) custa cerca de US$ 915 e ainda falha na segunda com cerca de 10,3% de erros, porque os 2 App Servers agora ficam sem slots enquanto esperam cerca de 200 ms em cada busca. Com um terceiro App Server ela passa, a cerca de US$ 985 por mês, acima do orçamento de US$ 900. Só mais App Servers não ajudam: com 4 e um PostgreSQL, cerca de 83,3% das requisições falham na segunda.

A questão é esta: uma busca por uma palavra em qualquer parte de uma descrição é uma leitura completa do catálogo em um banco de dados, toda vez. Um índice de busca faz essa leitura uma vez, quando os metadados são gravados, então os conectores que rastreiam as fontes devem gravar no índice, e as buscas devem rodar lá.

## O que o simulador deixa de fora

Relevância, ranqueamento, sinônimos e tolerância a erros de digitação não são simulados: uma busca é só uma chamada de 20 ms que devolve 6 KB. O custo de uma varredura `LIKE` é modelado como um tempo que cresce com os dados lidos; uma real também depende do layout da tabela e do cache. A busca de texto completo do próprio PostgreSQL (`tsvector` com um índice GIN) evitaria a varredura, mas o simulador não consegue distingui-la de uma varredura `LIKE`, então este problema usa um Search Index. Linhagem, estatísticas de uso, direitos de acesso e perfis por coluna, que catálogos reais também coletam, não fazem parte deste problema. A API de cada fonte é um provedor com uma latência; fontes reais têm cada uma seus próprios limites. O preço do Kafka Connect é um valor didático.

## Coisas para testar

- Volte o Kafka Connect para os valores padrão e rode "Um dia útil normal". Veja a fila acumulada da Queue crescer.
- Dê à primeira tentativa uma réplica do PostgreSQL, depois um terceiro App Server. Compare o custo com o design de referência.
- Reduza o Elasticsearch para 1 shard (13 threads) e calcule se as 560 buscas por segundo da segunda ainda cabem.
