## 1

As verificações olham para um dia, mas quanto da tabela cada tarefa lê de fato? Calcule a leitura do job com a tabela como está, e por quanto tempo uma tarefa segura o executor por causa dela.

## 2

Com Particionamento `none`, cada tarefa lê a sua parte de 1/200 do ano inteiro: 4.380 GB ÷ 200 ≈ 22 GB, cerca de 44 s a 0,5 GB por segundo, para 2 s de verificações. Em 16 executores, o job então leva cerca de 10 minutos: dentro de 15, não dentro de 5. Mais nós comprariam tempo por um preço; ler menos é de graça.

## 3

Defina o Particionamento da Lakehouse Table Apache Iceberg como `day` (e os Dados armazenados como 4,4 TB). Cada tarefa então lê 0,06 GB em vez de 22 GB. Mantenha o Scheduler Airflow e um card Batch Compute Apache Spark no Amazon EMR com os 4 nós padrão de 4 executores, ligado à tabela com uma conexão Consulta.
