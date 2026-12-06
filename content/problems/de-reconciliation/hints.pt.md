## 1

Encontre o caminho crítico do trabalho. Ele termina quando a sua última tarefa termina, e uma tarefa sozinha tem cerca de 391 segundos-executor. Em uma noite comum, isso cabe em 720 s. Qual é o tamanho da janela quando o arquivo chega quatro horas atrasado, e quantos nós seriam necessários para encaixar essa tarefa nela?

## 2

Nenhum número de nós encurta uma única tarefa: a tarefa do grande lojista roda em um executor, qualquer que seja o tamanho do cluster, então um cluster maior fica quase todo ocioso enquanto ela termina. Divida-a em vez disso. "Salting (dividir tarefas quentes)" corta cada uma das maiores tarefas em pedaços iguais em executores diferentes. Quando nenhuma tarefa passa de algumas dezenas de segundos, o trabalho leva mais ou menos o seu trabalho total dividido pelos executores, e o tamanho do cluster volta a importar.

## 3

Um card de Batch Compute Apache Spark no Amazon EMR com 8 instâncias (32 executores) e "Salting (dividir tarefas quentes)" em 16, conectado com Query a um card de Object Storage Amazon S3 e com Query a um card de Data Warehouse Snowflake. Ele termina em cerca de 150 s.
