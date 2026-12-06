## 1

Uma exclusão precisa de um dia da sua tabela, 0,4 GB. Se nada na tabela diz onde um dia começa, quais arquivos podem ter linhas desse dia, e quanto o warehouse precisa ler para encontrá-las? Durante a execução chega uma exclusão a cada segundo, e as instâncias varrem 3 GB por segundo entre elas.

## 2

As instâncias dividem uma única taxa de varredura, então cada GB que uma exclusão lê é um GB atrás do qual os gráficos esperam. Organize a tabela para que as linhas de cada dia fiquem em arquivos só delas. Aí remover um dia toca só os arquivos desse dia, e os gráficos quase não percebem a execução.

## 3

Mantenha a forma: Client → App Server Go → Snowflake com 3 instâncias → Apache Iceberg, e Airflow → Amazon SQS → Workers Celery → o mesmo Snowflake. Defina o Particionamento da tabela Iceberg em Por dia e os seus Dados armazenados (TB) em 7,2.
