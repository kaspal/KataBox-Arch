## 1

Uma atualização de gráfico segura uma vaga do warehouse durante toda a varredura, e as instâncias do warehouse dividem a taxa de varredura entre as varreduras que rodam ao mesmo tempo. Quanto da tabela uma atualização lê, e em quantos arquivos? Agora imagine cinco vezes mais atualizações ao mesmo tempo.

## 2

Particione a tabela por hora, para que uma atualização leia cerca de 85 MB em vez de um dia inteiro (2 GB) ou do ano inteiro. Depois olhe os arquivos: 85 MB em arquivos de 50 KB são cerca de 1.707 arquivos para abrir, e abri-los leva mais que o limite de 4 s. A compactação os reescreve em poucos arquivos grandes. Do lado da ingestão, um dia de lançamento envia cinco vezes os lotes, então dê ao Processador de streams vagas de sobra e ao Stream partições suficientes para alimentá-las; essa mesma folga esvazia a fila acumulada depois que o processador volta.

## 3

Coloque um AWS ALB na frente de 6 App Servers Go que publicam no Apache Kafka com 96 partições. Um Processador de streams Apache Flink com 20 instâncias (a concorrência padrão de 4) escreve em uma Tabela lakehouse Apache Iceberg particionada por hora, com compactação de hora em hora e um tamanho-meta de arquivo de 256 MB. Um Data warehouse Snowflake com 5 instâncias, concorrência de 32 e taxa de varredura de 2 Gbps lê essa tabela por uma conexão Consulta.
