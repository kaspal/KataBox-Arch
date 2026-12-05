## 1

Cada alteração precisa esperar uma escrita no warehouse de cerca de 300 ms. Quantas escritas precisam estar em andamento ao mesmo tempo para acompanhar 12 alterações por segundo? E com 36 por segundo, ou quando cada escrita leva 1,8 s?

## 2

Três cards limitam, cada um, quantas alterações estão em andamento: o Stream entrega um registro por partição de cada vez, o Stream Processor mantém um slot durante toda a escrita, e o Data Warehouse executa um número fixo de escritas por instância. O que passa por segundo é o menor dos três dividido pelo tempo de uma escrita. Dimensione os três para o warehouse lento, não para o dia médio, e deixe o Stream guardar o que sobrar até que possa ser gravado.

## 3

Ligue o PostgreSQL com uma aresta Publish (captura de dados de alteração) a um Stream Apache Kafka com 24 partições. Consuma-o com Apache Flink, 2 instâncias com concorrência de 12 (24 slots), gravando no Snowflake com 3 instâncias (8 escritas cada, 24 no total). Mantenha um AWS ALB e 2 App Servers em Go na frente do banco de dados.
