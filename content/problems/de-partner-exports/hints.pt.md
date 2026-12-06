## 1

Some a noite. 600 arquivos, cerca de 2 s de trabalho cada, mais o overhead e o upload de cada arquivo: feitos um depois do outro, isso já é a maior parte dos 30 minutos. Agora imagine uma noite em que cada upload leva 2 s a mais. Quantas vezes o script paga esses 2 s, e onde isso deixa o prazo?

## 2

Os arquivos dos parceiros não dependem uns dos outros: qualquer arquivo pode ser gerado enquanto outro está sendo enviado. Um job de Batch Compute divide o trabalho em tarefas e roda tantas ao mesmo tempo quantos executores tiver, então o tempo é aproximadamente o trabalho total dividido pelos executores. Um nó já tem 4 vCPUs; o script usa uma.

## 3

Um Scheduler Airflow ligado com HTTP a um card Batch Compute Apache Spark on Amazon EMR com 1 instância e 4 executores por nó (o padrão), ligado com Query a um card Object Storage Amazon S3.
