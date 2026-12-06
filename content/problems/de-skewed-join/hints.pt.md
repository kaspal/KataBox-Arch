## 1

Encontre o caminho crítico. O trabalho termina quando a última tarefa termina, e a maior tarefa tem cerca de 330 segundos-executor, possivelmente até 1,5 vez isso. Em uma noite tranquila, isso já consome a maior parte dos 480 s. Agora imagine que a nuvem para essa tarefa e os executores só voltam aos 300 s. Quanto dela ainda falta rodar, e quando ela pode terminar?

## 2

Adicionar nós ou ativar "Execução especulativa" não deixa a maior tarefa nem um pouco menor: uma tarefa roda em um executor, e a cópia de uma tarefa enorme é igualmente enorme. "Checkpoints" salvam parte do trabalho de uma tarefa parada, mas a tarefa quente ainda precisa da maior parte dos seus 330 s depois que os executores voltam. O que a encolhe é "Salting (dividir tarefas quentes)": divida as maiores tarefas em pedaços suficientes para que cada um tenha algumas dezenas de segundos, e a duração do trabalho passa a ser o trabalho total dividido pelos executores. A partir daí, mais nós encurtam o trabalho, sim, e nós spot são baratos: cerca de US$ 61 por mês cada um com "Parcela spot" em 100%.

## 3

Cartão de Batch Compute Apache Spark on Amazon EMR com 10 instâncias, 4 executores por nó (40 executores), "Parcela spot" em 100%, "Salting (dividir tarefas quentes)" em 16 e "Checkpoints" ativado, ligado com Query a um cartão de Object Storage Amazon S3 e com Query a um cartão de Data Warehouse Snowflake.
