## 1

Uma busca por uma palavra no meio de uma descrição não pode usar um índice comum de banco de dados. Quantas dessas buscas de 200 ms 100 conexões de banco de dados conseguem terminar em um segundo, e quantas chegam em uma segunda-feira movimentada?

## 2

Busque onde as palavras já estão indexadas: grave cada tabela rastreada em um Search Index, e rode as buscas lá, a cerca de 20 ms cada. Depois dimensione os crawlers: um rastreamento segura um slot de conector por cerca de 0,3 s (a API da fonte mais a escrita), então 25 rastreamentos por segundo mantêm cerca de 8 slots ocupados, e cinco vezes os rastreamentos cerca de 40.

## 3

Coloque um AWS ALB na frente de 2 App Servers Go que buscam em um Search Index Elasticsearch nos valores padrão. Um Scheduler Airflow publica as tabelas a rastrear em uma Queue RabbitMQ, consumida pelo Kafka Connect com 2 instâncias e uma concorrência de 32 (64 slots), que grava no mesmo Elasticsearch.
