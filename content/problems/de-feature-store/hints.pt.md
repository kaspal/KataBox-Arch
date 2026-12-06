## 1

Três tipos de trabalho dividem um produto, e eles querem coisas muito diferentes: 800 leituras por segundo que precisam responder em milissegundos, cerca de 200 atualizações por segundo que precisam chegar em instantes e 2 grandes leituras de treinamento por segundo que podem levar um segundo. Qual armazenamento é feito para cada um? E quantas leituras por segundo um armazenamento aguenta quando cada consulta custa 300 ms e uma instância roda 8 por vez?

## 2

Um Cache na frente do warehouse só ajuda os usuários que voltam dentro do seu TTL. Cada falha de cache é uma consulta de 300 ms no warehouse, e mais tráfego significa mais falhas de cache ao mesmo tempo. Coloque as features de todos os usuários em um armazenamento online que responda cada leitura em poucos milissegundos, e deixe o Stream Processor gravar as atualizações direto nele; reserve o warehouse para as leituras de treinamento. Depois, dê folga ao caminho do stream: se cada atualização levar 100 ms a mais, quantas precisam estar em andamento para acompanhar 200 por segundo?

## 3

Coloque um AWS ALB na frente de 2 App Servers em Go e de um Generic Microservice para as leituras de treinamento. Os App Servers leem de um NoSQL Store ScyllaDB com 1 partição e publicam eventos em um Stream Apache Kafka com 32 partições. O Apache Flink, 4 instâncias com concorrência de 8 (32 slots), consome o Stream e grava no mesmo ScyllaDB. O Microservice consulta um Data Warehouse Snowflake com 3 instâncias, varredura suficiente para o triplo das leituras de treinamento.
