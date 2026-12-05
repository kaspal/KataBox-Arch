## 1

O conjunto de treinamento precisa de 90 dias. A tabela guarda 730. Com o particionamento padrão da tabela, quanto dela cada tarefa lê para achar esses 90 dias, e quanto tempo isso leva a 0,5 GB/s?

## 2

Particione a tabela por dia: uma tarefa passa a ler só a sua parte dos 90 dias, cerca de 1 GB em vez de 8,1 GB. Some o tempo de uma tarefa (2 s de trabalho, 0,2 s de overhead, a sua leitura, uma escrita curta) e multiplique por 900 tarefas: esses são os executor-segundos de que o job precisa. Divida pelos 225 s que o snapshot urgente permite, e deixe folga.

## 3

Defina o Particionamento da Lakehouse Table Iceberg em Por dia (e os Dados armazenados (TB) em 7,3). Rode o job em um card Batch Compute Spark on EMR com 8 nós de 4 executores (32 executores), que lê a tabela e grava os arquivos do snapshot em um card Object Storage S3.
