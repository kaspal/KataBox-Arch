## 1

Nada no design consegue distinguir um evento da UE de um dos EUA, então todo lugar onde um evento pode cair precisa servir para os dois. Liste todos os cards que guardam um evento: o stream, a tabela de consentimentos, o lake. Depois pergunte para onde cada um deles vai em um dia ruim, quando uma região é perdida ou um primário falha.

## 2

Um standby faz parte do pipeline. Se a ingestão fizer failover para uma região dos EUA, ou se a réplica da tabela de consentimentos estiver nos EUA, a primeira falha leva dados da UE para fora da UE. Rode o pipeline inteiro em duas regiões que tenham a tag `eu`, e mantenha a réplica da tabela de consentimentos na outra região da UE. Só o warehouse com os agregados pertence aos EUA. Cada região da UE precisa levar o pico inteiro sozinha.

## 3

Um Client com 2 Novas tentativas, Backoff entre tentativas de 200 ms e Jitter do backoff Completo chama um card DNS Route 53 (TTL 30 s, Round robin) que aponta para duas regiões com a tag `eu`, eu-west e eu-central. Cada uma tem um AWS ALB, 2 App Servers Go, um Stream Apache Kafka com 128 Partições, um Stream Processor Apache Flink com 32 Instâncias (a Concorrência por instância padrão de 4), um NoSQL Store DynamoDB e uma Lakehouse Table Apache Iceberg (Particionamento Por dia, Compactação De hora em hora). O DynamoDB de eu-west está ligado com Replicar ao de eu-central. Uma região com a tag `us` tem um AWS ALB, 2 App Servers Go e um Data Warehouse Snowflake com 4 Instâncias para o painel; o Client chama esse ALB diretamente.
