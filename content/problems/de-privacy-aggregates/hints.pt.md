## 1

Liste cada cartão que armazena um evento de corrida bruto: o stream em que ele é publicado e o lake em que é gravado. Cada um deles precisa ficar em uma região marcada como `eu`. Depois, encontre o único cartão que o grupo insiste em manter nos EUA. O que precisa viajar entre os dois, e o que não pode?

## 2

Não copie os eventos para a região central para agregá-los lá: a cópia é a violação. Rode todo o pipeline bruto em uma região da UE, e rode a consolidação de cada hora lá também, ao lado do lake. As tarefas da consolidação então gravam apenas os KPIs por cidade do outro lado, no warehouse nos EUA. Dimensione o Stream Processor para o pico da noite: cerca de 2.000 eventos por segundo, cada um segurando um slot por cerca de 60 ms, e dê ao stream mais partições do que slots.

## 3

Um Client chama um AWS ALB em uma região marcada como `eu`, na frente de 2 App Servers Go que publicam em um Stream Apache Kafka com 256 partições. Um Stream Processor Apache Flink com 40 instâncias o consome e grava com Query em uma Lakehouse Table Apache Iceberg, tudo nessa região. Um cartão de Batch Compute Apache Spark on Amazon EMR com 1 instância, na mesma região da UE, é ligado com Query ao lake e com Query a um Data Warehouse Snowflake em uma região marcada como `us`. O Client também chama um AWS ALB na região dos EUA, na frente de 2 App Servers Go ligados com Query ao warehouse.
